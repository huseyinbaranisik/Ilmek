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
const { Op, fn, col, where, literal } = require("sequelize");
const db = require("../data/db");
const Urun = require("../models/urun");
const Kullanici = require("../models/kullanici");
const Siparis = require("../models/siparis");
const { yazi, epostaMi } = require("../helpers/girdi");

// ---------- Sepet sayfası ----------
// Sayfanın içini public/js/site.js dolduruyor (sepet tarayıcıda olduğu için)
exports.sepet = (req, res) => {
  res.render("sepet");
};

// ---------- Sepetteki ürünlerin bilgileri (site.js çağırır) ----------
// Örnek: /api/sepet?idler=3,5,8  ->  [{ id, baslik, fiyat, stok, resim, slug, satici }, ...]
// Satıştan kalkmış ürünler listede DÖNMEZ; site.js onları tarayıcıdaki sepetten siler.
exports.sepetBilgisi = async (req, res, next) => {
  try {
    const idler = yazi(req.query.idler).split(",").map(Number).filter(id => Number.isInteger(id) && id > 0).slice(0, 100);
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
        satici: urun.kullanici.magazaAdi || urun.kullanici.kullaniciAdi,
      });
    }
    res.json(liste);
  } catch (hata) {
    next(hata);
  }
};

// ---------- Ödeme sayfası ----------
exports.odemeSayfasi = async (req, res, next) => {
  try {
    let ben = null;
    if (req.session.isAuth) {
      ben = await Kullanici.findByPk(req.session.kullanici.id);
    }
    res.render("odeme", { ben: ben, hatalar: [], form: {} });
  } catch (hata) {
    next(hata);
  }
};

// Üyenin teslimat bilgileri tam mı? (ad soyad, telefon, e-posta, adres)
function bilgileriTamMi(kisi) {
  return kisi && kisi.adSoyad && kisi.telefon && kisi.eposta && kisi.adres;
}

// Tarayıcıdan gelen sepeti okur ve temizler: { "3": 2, "5": 1 } (ürün id -> toplam adet)
// - JSON bozuksa, dizi değilse ya da bir satır bozuksa null döner (sepet geçersiz).
// - Aynı ürün iki ayrı satırda gelirse adetler TOPLANIR. Yoksa her satır stoğu ayrı ayrı
//   geçer ve stok eksiye düşer (stok 1 iken 1+1 adet satılırdı).
function sepetiOku(metin) {
  let sepet;
  try {
    sepet = JSON.parse(metin || "[]");
  } catch (e) {
    return null;
  }
  if (!Array.isArray(sepet)) return null;
  const adetler = {};
  for (const parca of sepet) {
    if (!parca || typeof parca !== "object") return null;
    const id = Number(parca.id);
    const adet = Number(parca.adet);
    // Sadece pozitif tam sayılar: "1.9", "1abc", [1,2] gibi değerler kabul edilmez
    if (!Number.isInteger(id) || id < 1 || !Number.isInteger(adet) || adet < 1) return null;
    adetler[id] = (adetler[id] || 0) + adet;
  }
  return adetler;
}

// ---------- Ödeme yap: siparişleri oluştur ----------
exports.odemeYap = async (req, res, next) => {
  try {
    const hatalar = [];
    const form = req.body;

    // Giriş yapmış üye mi?
    let ben = null;
    if (req.session.isAuth) {
      ben = await Kullanici.findByPk(req.session.kullanici.id);
    }

    // 1) Sepet: formdaki gizli alanda JSON olarak geliyor
    const adetler = sepetiOku(yazi(form.sepet));
    const kalemler = [];
    if (adetler === null) {
      hatalar.push("Sepetiniz okunamadı. Sepet sayfasını yenileyip tekrar deneyin.");
    } else if (Object.keys(adetler).length == 0) {
      hatalar.push("Sepetiniz boş.");
    } else {
      // Sepetteki her ürünü veritabanından kontrol et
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
    }

    // 2) Teslimat bilgileri
    // Üyenin bilgileri hesabında kayıtlıysa onları kullan, yoksa formdan al.
    let teslimat;
    if (ben && bilgileriTamMi(ben)) {
      teslimat = { adSoyad: ben.adSoyad, telefon: ben.telefon, eposta: ben.eposta, adres: ben.adres };
    } else {
      teslimat = {
        adSoyad: yazi(form.adSoyad).slice(0, 80),
        telefon: yazi(form.telefon).replace(/\s/g, ""),
        eposta: yazi(form.eposta).toLowerCase().slice(0, 100),   // küçük harf: sorgularken büyük/küçük farkı olmasın
        adres: yazi(form.adres).slice(0, 500),
      };
      if (teslimat.adSoyad.length < 3) hatalar.push("Ad soyad yazın.");
      if (!/^0?5\d{9}$/.test(teslimat.telefon)) hatalar.push("Telefon numarası 05xx xxx xx xx şeklinde olmalı.");
      if (!epostaMi(teslimat.eposta)) hatalar.push("Geçerli bir e-posta adresi yazın (ornek@site.com).");
      if (teslimat.adres.length < 10) hatalar.push("Teslimat adresini açık yazın.");
    }

    // 3) Kart bilgileri (her alışverişte girilir, üye de misafir de)
    const kartSahibi = yazi(form.kartSahibi);
    const kartNo = yazi(form.kartNo).replace(/\s/g, "");   // boşlukları sil
    const sonKullanma = yazi(form.sonKullanma);             // "AA/YY"
    const cvv = yazi(form.cvv);

    if (kartSahibi.length < 3) hatalar.push("Kart üzerindeki ismi yazın.");
    if (!/^\d{16}$/.test(kartNo)) hatalar.push("Kart numarası 16 haneli olmalı.");
    if (!/^\d{3}$/.test(cvv)) hatalar.push("CVV 3 haneli olmalı.");

    // Son kullanma tarihi: ay 1-12 arası olmalı ve tarih geçmemiş olmalı
    const parcalar = sonKullanma.split("/");
    const ay = parseInt(parcalar[0]);
    const yil = 2000 + parseInt(parcalar[1]);
    const bugun = new Date();
    if (!/^\d{1,2}\/\d{2}$/.test(sonKullanma) || !(ay >= 1 && ay <= 12)) {
      hatalar.push("Son kullanma tarihi AA/YY şeklinde olmalı (örnek: 08/28).");
    } else if (yil < bugun.getFullYear() || (yil == bugun.getFullYear() && ay < bugun.getMonth() + 1)) {
      hatalar.push("Kartın son kullanma tarihi geçmiş.");
    }

    // Hata varsa formu tekrar göster (kart numarası ve CVV'yi geri doldurmuyoruz)
    const formGeri = { adSoyad: yazi(form.adSoyad), telefon: yazi(form.telefon), eposta: yazi(form.eposta),
      adres: yazi(form.adres), aliciNotu: yazi(form.aliciNotu), kartSahibi: kartSahibi, sonKullanma: sonKullanma };
    if (hatalar.length > 0) {
      return res.render("odeme", { ben: ben, hatalar: hatalar, form: formGeri });
    }

    // 4) Üye bilgilerini ilk kez yazdıysa hesabına kaydet, bir dahakine sormayalım
    if (ben && !bilgileriTamMi(ben)) {
      await ben.update(teslimat);
    }

    // 5) Siparişleri oluştur ve stoktan düş. Hepsi bir TRANSACTION içinde:
    //    biri olmazsa (ör. bu arada başkası son ürünü aldıysa) hiçbiri kaydedilmez, her şey geri alınır.
    // Zamanın sonuna rastgele 4 rakam: aynı anda ödeyen iki kişi aynı numarayı alıp birbirinin siparişini görmesin
    const siparisNo = "IL-" + Date.now() + crypto.randomInt(1000, 10000);
    try {
      await db.transaction(async (t) => {
        for (const kalem of kalemler) {
          // Stoğu sadece yeterliyse düş: UPDATE urun SET stok = stok - 2 WHERE id = 5 AND stok >= 2
          // Aynı anda gelen iki sipariş bile stoğu eksiye düşüremez.
          const [degisen] = await Urun.update(
            { stok: literal("stok - " + kalem.adet) },
            { where: { id: kalem.urun.id, stok: { [Op.gte]: kalem.adet } }, transaction: t }
          );
          if (degisen === 0) throw new Error("STOK:" + kalem.urun.baslik);

          await Siparis.create({
            siparisNo: siparisNo,
            adet: kalem.adet,
            toplam: kalem.adet * kalem.urun.fiyat,   // fiyat veritabanından
            adSoyad: teslimat.adSoyad,
            telefon: teslimat.telefon,
            eposta: teslimat.eposta,
            adres: teslimat.adres,
            aliciNotu: yazi(form.aliciNotu).slice(0, 500) || null,
            kartSon4: kartNo.slice(-4),             // sadece son 4 hane!
            urunId: kalem.urun.id,
            aliciId: ben ? ben.id : null,           // misafirse boş
            saticiId: kalem.urun.kullaniciId,
          }, { transaction: t });
        }
      });
    } catch (hata) {
      if (!String(hata.message).startsWith("STOK:")) throw hata;
      const ad = hata.message.slice(5);
      return res.render("odeme", { ben: ben, hatalar: [ad + " az önce tükendi ya da stok yetmiyor. Sepetinizi güncelleyin."], form: formGeri });
    }

    // Misafir de bu oturumda siparişini görebilsin diye numarayı oturuma yaz
    if (!req.session.siparisNolari) req.session.siparisNolari = [];
    req.session.siparisNolari.push(siparisNo);
    req.session.yeniSiparisNo = siparisNo;   // "Teşekkürler" ekranı ve sepeti boşaltma sadece bir kere

    res.redirect("/siparis/" + siparisNo);
  } catch (hata) {
    next(hata);
  }
};

// ---------- Sipariş detayı ----------
// Kim görebilir: siparişi veren üye, bu oturumda sipariş veren misafir, admin
exports.siparisDetay = async (req, res, next) => {
  try {
    const satirlar = await Siparis.findAll({
      where: { siparisNo: req.params.siparisNo },
      include: [Urun, { model: Kullanici, as: "satici" }],
    });
    if (satirlar.length == 0) return next(); // böyle sipariş yok -> 404

    let gorebilir = false;
    const ben = req.session.kullanici;
    if (ben && (ben.admin || satirlar[0].aliciId == ben.id)) gorebilir = true;
    if (req.session.siparisNolari && req.session.siparisNolari.includes(req.params.siparisNo)) gorebilir = true;
    if (!gorebilir) return next();

    // Ödemeden hemen sonra bir kere "Teşekkürler" ve sepeti boşalt; sayfa sonra açılınca normal görünsün
    const yeni = req.session.yeniSiparisNo === req.params.siparisNo;
    delete req.session.yeniSiparisNo;
    res.render("siparis", { satirlar: satirlar, yeni: yeni });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Sipariş sorgulama (misafirler için) ----------
// Sipariş numarası ve e-posta doğruysa siparişi gösterir (e-postada büyük/küçük harf önemsiz)
exports.siparisSorgula = async (req, res, next) => {
  try {
    const no = yazi(req.query.no).toUpperCase();   // "il-1007" de olur
    const eposta = yazi(req.query.eposta);
    let hata = null;

    if (no && eposta) {
      const satir = await Siparis.findOne({
        where: { siparisNo: no, [Op.and]: [where(fn("lower", col("eposta")), eposta.toLowerCase())] },
      });
      if (satir) {
        // Doğru: bu oturumda görebilsin, detay sayfasına gönder
        if (!req.session.siparisNolari) req.session.siparisNolari = [];
        req.session.siparisNolari.push(no);
        return res.redirect("/siparis/" + no);
      }
      hata = "Bu numara ve e-posta ile bir sipariş bulunamadı.";
    }
    res.render("siparis-sorgula", { no: no, eposta: eposta, hata: hata });
  } catch (hata) {
    next(hata);
  }
};
