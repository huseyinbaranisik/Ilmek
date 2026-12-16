// ============================================================
//  controller/sepet.js - Sepet, ödeme ve sipariş sorgulama
//
//  Sepet sunucuda DEĞİL, tarayıcıda (localStorage) tutulur. Bu yüzden misafir de sepet oluşturabilir.
//  Sepetin içinde sadece ürün id'si ve adet var: [{ id: 3, adet: 2 }, ...]
//  Fiyatı her zaman veritabanından alıyoruz, tarayıcıdan gelen fiyata güvenmiyoruz.
//
//  Ödeme sahte: kart bilgileri kontrol edilir ama kartın sadece son 4 hanesi kaydedilir.
// ============================================================
const crypto = require("crypto");
const Sequelize = require("sequelize");
const db = require("../data/db");
const Urun = require("../models/urun");
const Kullanici = require("../models/kullanici");
const Siparis = require("../models/siparis");
const girdi = require("../helpers/girdi");

const Op = Sequelize.Op;             // Op.gte = "büyük ya da eşit", Op.and = "ve"
const fn = Sequelize.fn;
const col = Sequelize.col;
const where = Sequelize.where;
const literal = Sequelize.literal;   // SQL'e olduğu gibi yazılan parça: "stok - 2"

// ================= KÜÇÜK YARDIMCILAR =================

// Mağaza adı varsa o, yoksa kullanıcı adı
function saticiAdi(kullanici) {
  if (kullanici.magazaAdi) {
    return kullanici.magazaAdi;
  }
  return kullanici.kullaniciAdi;
}

// Giriş yapmışsa kullanıcının veritabanındaki kaydı, misafirse null
async function girisYapanUye(req) {
  if (req.session.isAuth) {
    return Kullanici.findByPk(req.session.kullanici.id);
  }
  return null;
}

// Siparişi bu oturumda görebilsin diye numarayı oturuma (session) yaz
function siparisNoyuOturumaYaz(req, siparisNo) {
  if (!req.session.siparisNolari) {
    req.session.siparisNolari = [];
  }
  req.session.siparisNolari.push(siparisNo);
}

// ================= SEPET SAYFASI =================
// Sayfanın içini public/js/site.js dolduruyor (sepet tarayıcıda olduğu için)
function sepet(req, res) {
  res.render("sepet");
}

// "3,5,abc,8" -> [3, 5, 8]  (sadece pozitif tam sayılar, en fazla 100 tane)
function idleriOku(metin) {
  const parcalar = metin.split(",");
  const idler = [];
  for (const parca of parcalar) {
    const id = Number(parca);
    if (Number.isInteger(id) && id > 0) {
      idler.push(id);
    }
  }
  return idler.slice(0, 100);
}

// ---------- Sepetteki ürünlerin bilgileri (site.js çağırır) ----------
// Örnek: /api/sepet?idler=3,5,8  ->  [{ id, baslik, fiyat, stok, resim, slug, satici }, ...]
// Satıştan kalkmış ürünler listede DÖNMEZ; site.js onları tarayıcıdaki sepetten siler.
async function sepetBilgisi(req, res, next) {
  try {
    const idler = idleriOku(girdi.yazi(req.query.idler));
    // where: { id: [3, 5, 8] } -> SQL: WHERE id IN (3, 5, 8)
    const urunler = await Urun.findAll({ where: { id: idler, onayli: true }, include: Kullanici });
    const liste = [];
    for (const urun of urunler) {
      liste.push({
        id: urun.id,
        baslik: urun.baslik,
        fiyat: urun.fiyat,
        stok: urun.stok,
        resim: urun.resim,
        slug: urun.slug,
        satici: saticiAdi(urun.kullanici),
      });
    }
    res.json(liste);
  } catch (hata) {
    next(hata);
  }
}

// ================= ÖDEME SAYFASI =================
async function odemeSayfasi(req, res, next) {
  try {
    const ben = await girisYapanUye(req);
    res.render("odeme", { ben: ben, hatalar: [], form: {} });
  } catch (hata) {
    next(hata);
  }
}

// Üyenin teslimat bilgileri tam mı? (ad soyad, telefon, e-posta, adres)
function bilgileriTamMi(kisi) {
  if (!kisi) return false;
  if (!kisi.adSoyad) return false;
  if (!kisi.telefon) return false;
  if (!kisi.eposta) return false;
  if (!kisi.adres) return false;
  return true;
}

// Tarayıcıdan gelen sepeti okur ve temizler: { "3": 2, "5": 1 } (ürün id -> toplam adet)
// - JSON bozuksa, dizi değilse ya da bir satır bozuksa null döner (sepet geçersiz).
// - Aynı ürün iki ayrı satırda gelirse adetler TOPLANIR. Yoksa her satır stoğu ayrı ayrı
//   geçer ve stok eksiye düşer (stok 1 iken 1+1 adet satılırdı).
function sepetiOku(metin) {
  if (!metin) {
    metin = "[]";
  }

  let sepetListesi;
  try {
    sepetListesi = JSON.parse(metin);
  } catch (e) {
    return null;   // bozuk JSON
  }
  if (!Array.isArray(sepetListesi)) {
    return null;
  }

  const adetler = {};
  for (const parca of sepetListesi) {
    if (!parca || typeof parca !== "object") {
      return null;
    }
    const id = Number(parca.id);
    const adet = Number(parca.adet);
    // Sadece pozitif tam sayılar: "1.9", "1abc", [1,2] gibi değerler kabul edilmez
    if (!Number.isInteger(id) || id < 1) return null;
    if (!Number.isInteger(adet) || adet < 1) return null;

    if (adetler[id] === undefined) {
      adetler[id] = 0;
    }
    adetler[id] = adetler[id] + adet;
  }
  return adetler;
}

// 1) Sepetteki her ürünü veritabanından kontrol eder. Sorun yoksa { urun, adet } listesi döner,
//    sorunları hatalar dizisine ekler.
async function sepetiKontrolEt(adetler, ben, hatalar) {
  const kalemler = [];
  if (adetler === null) {
    hatalar.push("Sepetiniz okunamadı. Sepet sayfasını yenileyip tekrar deneyin.");
    return kalemler;
  }
  if (Object.keys(adetler).length == 0) {
    hatalar.push("Sepetiniz boş.");
    return kalemler;
  }

  for (const id in adetler) {
    const adet = adetler[id];
    const urun = await Urun.findOne({ where: { id: id, onayli: true } });
    if (!urun) {
      hatalar.push("Sepetinizdeki bir ürün artık satışta değil, sepetten çıkarın.");
    } else if (adet > urun.stok) {
      hatalar.push(urun.baslik + " için stokta sadece " + urun.stok + " adet var.");
    } else if (ben && urun.kullaniciId == ben.id) {
      hatalar.push(urun.baslik + " sizin ürününüz, kendi ürününüzü alamazsınız.");
    } else {
      kalemler.push({ urun: urun, adet: adet });
    }
  }
  return kalemler;
}

// 2) Teslimat bilgileri
// Üyenin bilgileri hesabında kayıtlıysa onları kullan, yoksa formdan al ve kontrol et.
function teslimatBilgisi(form, ben, hatalar) {
  if (ben && bilgileriTamMi(ben)) {
    return { adSoyad: ben.adSoyad, telefon: ben.telefon, eposta: ben.eposta, adres: ben.adres };
  }

  const teslimat = {
    adSoyad: girdi.yazi(form.adSoyad).slice(0, 80),
    telefon: girdi.boslukSil(girdi.yazi(form.telefon)),
    eposta: girdi.yazi(form.eposta).toLowerCase().slice(0, 100),   // küçük harf: sorgularken büyük/küçük farkı olmasın
    adres: girdi.yazi(form.adres).slice(0, 500),
  };
  if (teslimat.adSoyad.length < 3) {
    hatalar.push("Ad soyad yazın.");
  }
  if (!girdi.telefonMu(teslimat.telefon)) {
    hatalar.push("Telefon numarası 05xx xxx xx xx şeklinde olmalı.");
  }
  if (!girdi.epostaMi(teslimat.eposta)) {
    hatalar.push("Geçerli bir e-posta adresi yazın (ornek@site.com).");
  }
  if (teslimat.adres.length < 10) {
    hatalar.push("Teslimat adresini açık yazın.");
  }
  return teslimat;
}

// Son kullanma tarihi "AA/YY" biçiminde mi? Ay 1 ya da 2 rakam, yıl 2 rakam: "8/28", "08/28"
function sonKullanmaBicimiDogruMu(sonKullanma) {
  const parcalar = sonKullanma.split("/");
  if (parcalar.length !== 2) {
    return false;
  }
  const ayKismi = parcalar[0];
  const yilKismi = parcalar[1];
  if (ayKismi.length < 1 || ayKismi.length > 2 || !girdi.sadeceRakamMi(ayKismi)) {
    return false;
  }
  if (yilKismi.length !== 2 || !girdi.sadeceRakamMi(yilKismi)) {
    return false;
  }
  return true;
}

// 3) Kart bilgileri (her alışverişte girilir, üye de misafir de). Sahte ödeme: sadece biçim kontrolü.
function kartiKontrolEt(kart, hatalar) {
  if (kart.sahibi.length < 3) {
    hatalar.push("Kart üzerindeki ismi yazın.");
  }
  if (kart.no.length !== 16 || !girdi.sadeceRakamMi(kart.no)) {
    hatalar.push("Kart numarası 16 haneli olmalı.");
  }
  if (kart.cvv.length !== 3 || !girdi.sadeceRakamMi(kart.cvv)) {
    hatalar.push("CVV 3 haneli olmalı.");
  }

  // Son kullanma tarihi: ay 1-12 arası olmalı ve tarih geçmemiş olmalı
  const parcalar = kart.sonKullanma.split("/");
  const ay = parseInt(parcalar[0]);
  const yil = 2000 + parseInt(parcalar[1]);   // "28" -> 2028
  const bugun = new Date();
  const buYil = bugun.getFullYear();
  const buAy = bugun.getMonth() + 1;          // getMonth 0'dan başlar

  const ayGecerli = ay >= 1 && ay <= 12;
  if (!sonKullanmaBicimiDogruMu(kart.sonKullanma) || !ayGecerli) {
    hatalar.push("Son kullanma tarihi AA/YY şeklinde olmalı (örnek: 08/28).");
  } else if (yil < buYil || (yil == buYil && ay < buAy)) {
    hatalar.push("Kartın son kullanma tarihi geçmiş.");
  }
}

// 5) Siparişleri oluştur ve stoktan düş. Hepsi bir TRANSACTION içinde:
//    biri olmazsa (ör. bu arada başkası son ürünü aldıysa) hiçbiri kaydedilmez, her şey geri alınır (rollback).
//    Stok yetmezse "STOK:<ürün adı>" mesajlı bir hata fırlatır.
async function siparisleriKaydet(siparis) {
  const t = await db.transaction();   // transaction başladı
  try {
    for (const kalem of siparis.kalemler) {
      // Stoğu sadece yeterliyse düş: UPDATE urun SET stok = stok - 2 WHERE id = 5 AND stok >= 2
      // Aynı anda gelen iki sipariş bile stoğu eksiye düşüremez.
      const sonuc = await Urun.update(
        { stok: literal("stok - " + kalem.adet) },
        { where: { id: kalem.urun.id, stok: { [Op.gte]: kalem.adet } }, transaction: t }
      );
      const degisenSatir = sonuc[0];   // update kaç satırı değiştirdi
      if (degisenSatir === 0) {
        throw new Error("STOK:" + kalem.urun.baslik);
      }

      await Siparis.create({
        siparisNo: siparis.siparisNo,
        adet: kalem.adet,
        toplam: kalem.adet * kalem.urun.fiyat,   // fiyat veritabanından
        adSoyad: siparis.teslimat.adSoyad,
        telefon: siparis.teslimat.telefon,
        eposta: siparis.teslimat.eposta,
        adres: siparis.teslimat.adres,
        aliciNotu: siparis.aliciNotu,
        kartSon4: siparis.kartSon4,              // sadece son 4 hane!
        urunId: kalem.urun.id,
        aliciId: siparis.aliciId,                // misafirse boş (null)
        saticiId: kalem.urun.kullaniciId,
      }, { transaction: t });
    }
    await t.commit();      // hepsi tamam: kaydet
  } catch (hata) {
    await t.rollback();    // bir sorun var: hepsini geri al
    throw hata;
  }
}

// ---------- Ödeme yap: siparişleri oluştur ----------
async function odemeYap(req, res, next) {
  try {
    const hatalar = [];
    const form = req.body;
    const ben = await girisYapanUye(req);

    // 1) Sepet: formdaki gizli alanda JSON olarak geliyor
    const adetler = sepetiOku(girdi.yazi(form.sepet));
    const kalemler = await sepetiKontrolEt(adetler, ben, hatalar);

    // 2) Teslimat bilgileri
    const teslimat = teslimatBilgisi(form, ben, hatalar);

    // 3) Kart bilgileri
    const kart = {
      sahibi: girdi.yazi(form.kartSahibi),
      no: girdi.boslukSil(girdi.yazi(form.kartNo)),
      sonKullanma: girdi.yazi(form.sonKullanma),   // "AA/YY"
      cvv: girdi.yazi(form.cvv),
    };
    kartiKontrolEt(kart, hatalar);

    // Hata varsa formu tekrar göster (kart numarası ve CVV'yi geri doldurmuyoruz)
    const formGeri = {
      adSoyad: girdi.yazi(form.adSoyad),
      telefon: girdi.yazi(form.telefon),
      eposta: girdi.yazi(form.eposta),
      adres: girdi.yazi(form.adres),
      aliciNotu: girdi.yazi(form.aliciNotu),
      kartSahibi: kart.sahibi,
      sonKullanma: kart.sonKullanma,
    };
    if (hatalar.length > 0) {
      return res.render("odeme", { ben: ben, hatalar: hatalar, form: formGeri });
    }

    // 4) Üye bilgilerini ilk kez yazdıysa hesabına kaydet, bir dahakine sormayalım
    if (ben && !bilgileriTamMi(ben)) {
      await ben.update(teslimat);
    }

    // 5) Siparişleri kaydet
    // Zamanın sonuna rastgele 4 rakam: aynı anda ödeyen iki kişi aynı numarayı alıp birbirinin siparişini görmesin
    const siparisNo = "IL-" + Date.now() + crypto.randomInt(1000, 10000);

    let aliciNotu = girdi.yazi(form.aliciNotu).slice(0, 500);
    if (aliciNotu === "") {
      aliciNotu = null;
    }
    let aliciId = null;
    if (ben) {
      aliciId = ben.id;
    }

    try {
      await siparisleriKaydet({
        siparisNo: siparisNo,
        kalemler: kalemler,
        teslimat: teslimat,
        aliciNotu: aliciNotu,
        kartSon4: kart.no.slice(-4),
        aliciId: aliciId,
      });
    } catch (hata) {
      // Stok hatası değilse genel hata sayfasına
      if (!String(hata.message).startsWith("STOK:")) {
        throw hata;
      }
      const urunAdi = hata.message.slice("STOK:".length);
      return res.render("odeme", { ben: ben, hatalar: [urunAdi + " az önce tükendi ya da stok yetmiyor. Sepetinizi güncelleyin."], form: formGeri });
    }

    // Misafir de bu oturumda siparişini görebilsin diye numarayı oturuma yaz
    siparisNoyuOturumaYaz(req, siparisNo);
    req.session.yeniSiparisNo = siparisNo;   // "Teşekkürler" ekranı ve sepeti boşaltma sadece bir kere

    res.redirect("/siparis/" + siparisNo);
  } catch (hata) {
    next(hata);
  }
}

// ================= SİPARİŞ DETAYI =================
// Kim görebilir: siparişi veren üye, bu oturumda sipariş veren misafir, admin
function siparisiGorebilirMi(req, satirlar) {
  const ben = req.session.kullanici;
  if (ben && ben.admin) {
    return true;
  }
  if (ben && satirlar[0].aliciId == ben.id) {
    return true;
  }
  const oturumdakiNolar = req.session.siparisNolari;
  if (oturumdakiNolar && oturumdakiNolar.includes(req.params.siparisNo)) {
    return true;
  }
  return false;
}

async function siparisDetay(req, res, next) {
  try {
    // Bir siparişte birden çok ürün olabilir: her ürün ayrı satır, siparisNo aynı
    const satirlar = await Siparis.findAll({
      where: { siparisNo: req.params.siparisNo },
      include: [Urun, { model: Kullanici, as: "satici" }],
    });
    if (satirlar.length == 0) {
      return next();   // böyle sipariş yok -> 404
    }
    if (!siparisiGorebilirMi(req, satirlar)) {
      return next();   // başkasının siparişi -> 404 (var olduğu bile belli olmasın)
    }

    // Ödemeden hemen sonra bir kere "Teşekkürler" ve sepeti boşalt; sayfa sonra açılınca normal görünsün
    const yeni = req.session.yeniSiparisNo === req.params.siparisNo;
    delete req.session.yeniSiparisNo;
    res.render("siparis", { satirlar: satirlar, yeni: yeni });
  } catch (hata) {
    next(hata);
  }
}

// ================= SİPARİŞ SORGULAMA (misafirler için) =================
// Sipariş numarası ve e-posta doğruysa siparişi gösterir (e-postada büyük/küçük harf önemsiz)
async function siparisSorgula(req, res, next) {
  try {
    const no = girdi.yazi(req.query.no).toUpperCase();   // "il-1007" de olur
    const eposta = girdi.yazi(req.query.eposta);
    let hata = null;

    if (no && eposta) {
      // SQL: WHERE siparisNo = 'IL-...' AND lower(eposta) = 'ayse@site.com'
      const satir = await Siparis.findOne({
        where: { siparisNo: no, [Op.and]: [where(fn("lower", col("eposta")), eposta.toLowerCase())] },
      });
      if (satir) {
        // Doğru: bu oturumda görebilsin, detay sayfasına gönder
        siparisNoyuOturumaYaz(req, no);
        return res.redirect("/siparis/" + no);
      }
      hata = "Bu numara ve e-posta ile bir sipariş bulunamadı.";
    }
    res.render("siparis-sorgula", { no: no, eposta: eposta, hata: hata });
  } catch (hata) {
    next(hata);
  }
}

module.exports = {
  sepet: sepet,
  sepetBilgisi: sepetBilgisi,
  odemeSayfasi: odemeSayfasi,
  odemeYap: odemeYap,
  siparisDetay: siparisDetay,
  siparisSorgula: siparisSorgula,
};
