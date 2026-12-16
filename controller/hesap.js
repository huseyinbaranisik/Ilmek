// ============================================================
//  controller/hesap.js - Üyelerin işlemleri
//  Ürünlerim, gelen siparişler, siparişlerim, yorum, favori, hesap bilgileri
//  Bu fonksiyonlara sadece giriş yapmış kullanıcılar ulaşabilir (routes/hesap.js -> isAuth middleware)
// ============================================================
const Op = require("sequelize").Op;   // Op.ne = eşit değil, Op.or = veya
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Siparis = require("../models/siparis");
const Yorum = require("../models/yorum");
const Mesaj = require("../models/mesaj");
const Basvuru = require("../models/basvuru");
const kaydet = require("../helpers/kayit");
const magaza = require("../helpers/magaza");
const slugfield = require("../helpers/slugfield");
const puanGuncelle = require("../helpers/puan");
const dosya = require("../helpers/dosya");
const girdi = require("../helpers/girdi");

// Oturumdaki kullanıcının veritabanındaki kaydı
function beniBul(req) {
  return Kullanici.findByPk(req.session.kullanici.id);
}

// ================= MAĞAZA BAŞVURUSU =================
// Üye mağaza adını kendisi yazıp satıcı olamaz: başvurur, admin onaylar (controller/admin.js -> basvuruOnayla).

// Kullanıcının en son başvurusu (bekliyor mu, reddedildi mi?)
function sonBasvuru(kullaniciId) {
  return Basvuru.findOne({ where: { kullaniciId: kullaniciId }, order: [["createdAt", "DESC"], ["id", "DESC"]] });
}

async function magazaBasvuru(req, res, next) {
  try {
    const ben = await beniBul(req);
    const basvuru = await sonBasvuru(ben.id);
    res.render("hesap/magaza-basvuru", { ben: ben, basvuru: basvuru, DURUMLAR: Basvuru.DURUMLAR, form: {} });
  } catch (hata) {
    next(hata);
  }
}

// Başvuru formunda sorun varsa hata mesajını, yoksa null döndürür
async function basvuruHatasi(form, benimId) {
  if (form.magazaAdi.length < 3) {
    return "Mağaza adı en az 3 karakter olmalı.";
  }
  if (form.hakkinda.length < 20) {
    return "Kendini biraz anlat (en az 20 karakter): ne örüyorsun, ne kadar zamandır?";
  }
  const alinmis = await magaza.magazaAdiAlinmis(form.magazaAdi, benimId);
  if (alinmis) {
    return "Bu mağaza adı başka bir üyede var, başka bir ad seç.";
  }
  return null;
}

async function magazaBasvuruGonder(req, res, next) {
  try {
    const ben = await beniBul(req);
    if (ben.magazaAdi) {
      return res.redirect("/hesap/urunlerim");    // zaten mağazası var
    }

    const bekleyen = await Basvuru.findOne({ where: { kullaniciId: ben.id, durum: "bekliyor" } });
    if (bekleyen) {
      req.session.mesaj = { tur: "uyari", metin: "Zaten onay bekleyen bir başvurun var." };
      return res.redirect("/hesap/magaza-basvuru");
    }

    const form = {
      magazaAdi: girdi.yazi(req.body.magazaAdi).slice(0, 60),
      sehir: girdi.yazi(req.body.sehir).slice(0, 40),
      hakkinda: girdi.yazi(req.body.hakkinda).slice(0, 1000),
    };
    const hata = await basvuruHatasi(form, ben.id);
    if (hata) {
      const basvuru = await sonBasvuru(ben.id);
      return res.render("hesap/magaza-basvuru", { ben: ben, basvuru: basvuru, DURUMLAR: Basvuru.DURUMLAR, form: form, hata: hata });
    }

    await Basvuru.create({
      magazaAdi: form.magazaAdi,
      sehir: form.sehir,
      hakkinda: form.hakkinda,
      kullaniciId: ben.id,
    });
    await kaydet(req, "magaza-basvuru", form.magazaAdi);
    req.session.mesaj = { tur: "basari", metin: "Başvurun alındı. Admin onaylayınca ürün ekleyebileceksin." };
    res.redirect("/hesap/magaza-basvuru");
  } catch (hata) {
    next(hata);
  }
}

// ================= ÜRÜNLERİM (satıcı) =================
async function urunlerim(req, res, next) {
  try {
    const urunler = await Urun.findAll({
      where: { kullaniciId: req.session.kullanici.id },
      include: Kategori,
      order: [["createdAt", "DESC"]],
    });
    res.render("hesap/urunlerim", { urunler: urunler });
  } catch (hata) {
    next(hata);
  }
}

// Adresteki :id'li ürünü bulur. Yoksa ya da başkasınınsa null.
async function kendiUrunum(req) {
  const urun = await Urun.findByPk(req.params.id);
  if (!urun) {
    return null;
  }
  if (urun.kullaniciId != req.session.kullanici.id) {
    return null;
  }
  return urun;
}

// Hem "yeni ürün" hem "düzenle" aynı formu kullanır. Adreste :id varsa düzenleme.
async function urunFormu(req, res, next) {
  try {
    let urun = null;
    if (req.params.id) {
      urun = await kendiUrunum(req);
      if (!urun) {
        return next();   // yok ya da başkasının ürünü -> 404
      }
    }
    const kategoriler = await Kategori.findAll({ order: [["ad", "ASC"]] });
    res.render("hesap/urun-formu", { urun: urun, kategoriler: kategoriler, IPLIKLER: Urun.IPLIKLER });
  } catch (hata) {
    next(hata);
  }
}

// Formdaki ürün bilgilerini okur
function urunFormunuOku(req) {
  // İplik sadece listedekilerden biri olabilir
  let iplik = girdi.yazi(req.body.iplik);
  if (!Urun.IPLIKLER.includes(iplik)) {
    iplik = "Yün";
  }

  // Hazırlanma süresi 1-60 gün arası (sayı değilse 3 gün)
  let hazirlikGunu = girdi.tamSayi(req.body.hazirlikGunu);
  if (!(hazirlikGunu >= 1)) {        // NaN >= 1 de false olduğu için sayı olmayanı da yakalar
    hazirlikGunu = 3;
  }
  if (hazirlikGunu > 60) {
    hazirlikGunu = 60;
  }

  return {
    baslik: girdi.yazi(req.body.baslik),
    aciklama: girdi.yazi(req.body.aciklama),
    kategoriId: girdi.yazi(req.body.kategoriId),
    fiyat: girdi.tamSayi(req.body.fiyat),   // sadece rakam: "12.99" ya da "1e3" kabul edilmez
    stok: girdi.tamSayi(req.body.stok),
    iplik: iplik,
    hazirlikGunu: hazirlikGunu,
  };
}

// Ürün formunda sorun varsa hata mesajını, yoksa null döndürür
function urunHatasi(req, form, kategori, urun) {
  if (form.baslik == "" || !kategori) {
    return "Ürün adı ve kategori zorunlu.";
  }
  const fiyatGecerli = form.fiyat >= 1 && form.fiyat <= 1000000;
  if (!fiyatGecerli) {
    return "Fiyat 1 ile 1.000.000 ₺ arasında, kuruşsuz bir tam sayı olmalı.";
  }
  const stokGecerli = form.stok >= 0 && form.stok <= 9999;
  if (!stokGecerli) {
    return "Stok 0 ile 9999 arasında bir tam sayı olmalı.";
  }
  if (!urun && !req.file) {
    return "Yeni ürün için bir resim seçmelisiniz (jpg, png, webp, gif, en fazla 5 MB).";
  }
  if (req.resimHatali) {
    return "Seçtiğiniz dosya geçerli bir resim değil (jpg, png, webp, gif).";   // düzenlerken
  }
  return null;
}

// Var olan ürünü günceller
async function urunuGuncelle(req, urun, veri) {
  const eskiResim = urun.resim;
  // Düzenlenen ürün admin değilse tekrar onaya düşer
  if (!req.session.kullanici.admin) {
    veri.onayli = false;
  }
  await urun.update(veri);
  if (req.file) {
    dosya.dosyaSil(eskiResim);   // resim değiştiyse eskisini klasörden sil
  }
  req.session.mesaj = { tur: "basari", metin: "Ürün güncellendi." };
}

// Yeni ürün oluşturur
async function yeniUrunEkle(req, veri, baslik) {
  const admin = req.session.kullanici.admin;
  veri.slug = await slugfield.benzersizSlug(Urun, baslik);
  veri.onayli = admin;   // admin eklerse hemen yayında, üye eklerse onay bekler
  veri.kullaniciId = req.session.kullanici.id;
  await Urun.create(veri);
  if (admin) {
    req.session.mesaj = { tur: "basari", metin: "Ürün yayınlandı." };
  } else {
    req.session.mesaj = { tur: "basari", metin: "Ürün eklendi. Yönetici onaylayınca mağazanda görünecek." };
  }
}

// Not: Dosya yüklenen formlarda (multipart) CSRF anahtarı adreste gelir: action="...?_csrf=..."
// Çünkü csurf, multer formu okumadan önce çalışır ve req.body henüz boştur.
// multer dosyayı controller'dan ÖNCE kaydeder. Bu yüzden form hatalı çıkarsa yukleneniSil(req) ile
// o dosyayı geri siliyoruz; yoksa klasörde kimsenin kullanmadığı resimler birikir.
async function urunKaydet(req, res, next) {
  try {
    const form = urunFormunuOku(req);

    // Düzenleme mi?
    let urun = null;
    if (req.params.id) {
      urun = await kendiUrunum(req);
      if (!urun) {
        dosya.yukleneniSil(req);
        return next();
      }
    }
    let formAdresi = "/hesap/urun/yeni";
    if (urun) {
      formAdresi = "/hesap/urun/" + urun.id + "/duzenle";
    }

    // Kontroller
    const kategori = await Kategori.findByPk(form.kategoriId);
    const hata = urunHatasi(req, form, kategori, urun);
    if (hata) {
      dosya.yukleneniSil(req);
      req.session.mesaj = { tur: "hata", metin: hata };
      return res.redirect(formAdresi);
    }

    const veri = {
      baslik: form.baslik.slice(0, 100),
      aciklama: form.aciklama.slice(0, 3000),
      fiyat: form.fiyat,
      stok: form.stok,
      kategoriId: kategori.id,
      iplik: form.iplik,
      hazirlikGunu: form.hazirlikGunu,
    };
    // Resim dosyası klasöre kaydedildi (multer), veritabanına sadece adresini yazıyoruz
    if (req.file) {
      veri.resim = "/img/yuklenen/" + req.file.filename;
    }

    if (urun) {
      await urunuGuncelle(req, urun, veri);
    } else {
      await yeniUrunEkle(req, veri, form.baslik);
    }
    res.redirect("/hesap/urunlerim");
  } catch (hata) {
    dosya.yukleneniSil(req);
    next(hata);
  }
}

// Siparişi olan ürün silinmez, sadece satıştan kaldırılır (onayli = false).
// Yoksa alıcıların ödenmiş siparişleri de silinirdi (ürün-sipariş ilişkisi).
async function urunSil(req, res, next) {
  try {
    const urun = await kendiUrunum(req);
    if (!urun) {
      return next();   // başkasının ürünü -> 404
    }
    const siparisSayisi = await Siparis.count({ where: { urunId: urun.id } });
    if (siparisSayisi > 0) {
      await urun.update({ onayli: false });
      req.session.mesaj = { tur: "uyari", metin: "Bu ürünün siparişleri var; silinmedi, satıştan kaldırıldı. Siparişler korunuyor." };
    } else {
      await urun.destroy();
      dosya.dosyaSil(urun.resim);   // yüklenmiş resmi klasörden de sil
      req.session.mesaj = { tur: "basari", metin: "Ürün silindi." };
    }
    res.redirect("/hesap/urunlerim");
  } catch (hata) {
    next(hata);
  }
}

// ================= SİPARİŞLER =================

// Alıcı olarak verdiğim siparişler
async function siparislerim(req, res, next) {
  try {
    const benimId = req.session.kullanici.id;
    const siparisler = await Siparis.findAll({
      where: { aliciId: benimId },
      include: [Urun, { model: Kullanici, as: "satici" }],
      order: [["createdAt", "DESC"]],
    });

    // Hangi ürünlere zaten yorum yazmış ("Yorum yaz" / "Yorumunu düzenle" düğmesi için)
    const yorumlar = await Yorum.findAll({ where: { kullaniciId: benimId } });
    const yorumlananlar = [];
    for (const yorum of yorumlar) {
      yorumlananlar.push(yorum.urunId);
    }

    const okunmamislar = await okunmamisSayilari(siparisler, benimId);
    res.render("hesap/siparislerim", { siparisler: siparisler, yorumlananlar: yorumlananlar, okunmamislar: okunmamislar });
  } catch (hata) {
    next(hata);
  }
}

// Satıcı olarak bana gelen siparişler
async function gelenSiparisler(req, res, next) {
  try {
    const siparisler = await Siparis.findAll({
      where: { saticiId: req.session.kullanici.id },
      include: Urun,
      order: [["createdAt", "DESC"]],
    });
    const okunmamislar = await okunmamisSayilari(siparisler, req.session.kullanici.id);
    res.render("hesap/gelen-siparisler", { siparisler: siparisler, okunmamislar: okunmamislar });
  } catch (hata) {
    next(hata);
  }
}

// Sadece sıradaki duruma geçilebilir: hazırlanıyor -> kargoda -> teslim
function siradakiDurumMu(eskiDurum, yeniDurum) {
  if (eskiDurum == "hazirlaniyor" && yeniDurum == "kargoda") {
    return true;
  }
  if (eskiDurum == "kargoda" && yeniDurum == "teslim") {
    return true;
  }
  return false;
}

// Satıcı sipariş durumunu ilerletir
async function siparisDurum(req, res, next) {
  try {
    const siparis = await Siparis.findByPk(req.params.id);
    if (!siparis || siparis.saticiId != req.session.kullanici.id) {
      return next();
    }

    const yeniDurum = req.body.durum;
    if (!siradakiDurumMu(siparis.durum, yeniDurum)) {
      req.session.mesaj = { tur: "hata", metin: "Bu sipariş bu duruma geçirilemez." };
    } else {
      await siparis.update({ durum: yeniDurum });
      req.session.mesaj = { tur: "basari", metin: "Sipariş durumu: " + Siparis.DURUMLAR[yeniDurum].ad };
    }
    res.redirect("/hesap/gelen-siparisler");
  } catch (hata) {
    next(hata);
  }
}

// ================= MESAJLAR =================
// Her sipariş satırının altında alıcı ile satıcı yazışabilir.
// Misafir siparişinde alıcının hesabı olmadığı için mesajlaşma yok (satıcı telefonla ulaşır).

// Sipariş listelerinde "Mesajlar (2)" yazmak için: { siparisId: okunmamış mesaj sayısı }
async function okunmamisSayilari(siparisler, benimId) {
  const idler = [];
  for (const siparis of siparisler) {
    idler.push(siparis.id);
  }
  const mesajlar = await Mesaj.findAll({
    where: { siparisId: idler, okundu: false, gonderenId: { [Op.ne]: benimId } },   // siparisId: dizi -> IN (...)
  });

  const sayilar = {};
  for (const mesaj of mesajlar) {
    if (sayilar[mesaj.siparisId] === undefined) {
      sayilar[mesaj.siparisId] = 0;
    }
    sayilar[mesaj.siparisId] = sayilar[mesaj.siparisId] + 1;
  }
  return sayilar;
}

// Bu siparişin yazışmasını açabilir mi? Sadece siparişin alıcısı ve satıcısı. Değilse null.
async function konusmaSiparisi(req) {
  const siparis = await Siparis.findByPk(req.params.id, {
    include: [Urun, { model: Kullanici, as: "alici" }, { model: Kullanici, as: "satici" }],
  });
  if (!siparis) {
    return null;
  }
  const benimId = req.session.kullanici.id;
  if (siparis.aliciId != benimId && siparis.saticiId != benimId) {
    return null;
  }
  return siparis;
}

// Ben alıcıysam karşı taraf satıcı, satıcıysam alıcı (misafir siparişinde alıcı null)
function karsiTarafiBul(siparis, benimId) {
  if (siparis.aliciId == benimId) {
    return siparis.satici;
  }
  return siparis.alici;
}

// sort() için karşılaştırma fonksiyonları: negatif sayı dönerse a önce gelir
function eskidenYeniye(a, b) {
  return a.createdAt - b.createdAt;
}
function sonMesajiYeniOlanOnce(a, b) {
  return b.son.createdAt - a.son.createdAt;
}

// Bir siparişin mesajlarından mesaj kutusu satırı hazırlar
function konusmaSatiri(siparis, benimId) {
  // Mesajları zamana göre sırala, sonuncusunu ve okunmamışları bul
  siparis.mesajlar.sort(eskidenYeniye);
  const son = siparis.mesajlar[siparis.mesajlar.length - 1];

  let okunmamis = 0;
  for (const mesaj of siparis.mesajlar) {
    if (!mesaj.okundu && mesaj.gonderenId != benimId) {
      okunmamis = okunmamis + 1;
    }
  }

  return {
    siparis: siparis,
    son: son,
    okunmamis: okunmamis,
    karsiTaraf: karsiTarafiBul(siparis, benimId),
    benAliciyim: siparis.aliciId == benimId,
  };
}

// Mesaj kutusu: içinde mesaj olan bütün siparişlerim (alıcı ya da satıcı olarak), en son yazılan en üstte
async function mesajKutusu(req, res, next) {
  try {
    const benimId = req.session.kullanici.id;
    const siparisler = await Siparis.findAll({
      where: { [Op.or]: [{ aliciId: benimId }, { saticiId: benimId }] },
      include: [
        Urun,
        { model: Kullanici, as: "alici" },
        { model: Kullanici, as: "satici" },
        { model: Mesaj, required: true },   // required: true -> sadece mesajı olan siparişler (INNER JOIN)
      ],
    });

    const konusmalar = [];
    for (const siparis of siparisler) {
      konusmalar.push(konusmaSatiri(siparis, benimId));
    }
    konusmalar.sort(sonMesajiYeniOlanOnce);
    res.render("hesap/mesaj-kutusu", { konusmalar: konusmalar });
  } catch (hata) {
    next(hata);
  }
}

// Bir siparişin yazışması
async function mesajlar(req, res, next) {
  try {
    const siparis = await konusmaSiparisi(req);
    if (!siparis) {
      return next();   // başkasının siparişi ya da yok -> 404
    }
    const benimId = req.session.kullanici.id;

    // Karşı tarafın yazdığı okunmamış mesajları "okundu" yap (rozet sayısı düşer)
    await Mesaj.update(
      { okundu: true },
      { where: { siparisId: siparis.id, okundu: false, gonderenId: { [Op.ne]: benimId } } }
    );
    const mesajListesi = await Mesaj.findAll({
      where: { siparisId: siparis.id },
      include: { model: Kullanici, as: "gonderen" },
      order: [["createdAt", "ASC"]],   // eskiden yeniye, sohbet gibi
    });
    res.render("hesap/mesajlar", {
      siparis: siparis,
      mesajlar: mesajListesi,
      benAliciyim: siparis.aliciId == benimId,
      karsiTaraf: karsiTarafiBul(siparis, benimId),
    });
  } catch (hata) {
    next(hata);
  }
}

async function mesajGonder(req, res, next) {
  try {
    const siparis = await konusmaSiparisi(req);
    if (!siparis) {
      return next();
    }
    if (!siparis.aliciId) {
      req.session.mesaj = { tur: "hata", metin: "Misafir siparişlerinde mesajlaşma yok, alıcıya telefonla ulaşabilirsin." };
      return res.redirect("/hesap/siparis/" + siparis.id + "/mesajlar");
    }

    // Tarayıcı satır sonunu 2 karakter (\r\n) gönderir, 1 karakter (\n) sayalım
    const metin = girdi.yazi(req.body.metin).replaceAll("\r\n", "\n");
    if (metin.length < 1 || metin.length > 1000) {
      req.session.mesaj = { tur: "hata", metin: "Mesaj 1-1000 karakter olmalı." };
    } else {
      await Mesaj.create({ metin: metin, siparisId: siparis.id, gonderenId: req.session.kullanici.id });
    }
    res.redirect("/hesap/siparis/" + siparis.id + "/mesajlar#son");
  } catch (hata) {
    next(hata);
  }
}

// ================= YORUM =================
// Sadece ürünü teslim almış üye yorum yazabilir. Daha önce yazdıysa güncellenir.
async function yorumKaydet(req, res, next) {
  try {
    // Satıştan kalkmış (onaysız) ürüne yorum yazılmaz: ürün sayfası zaten 404 olur
    const urun = await Urun.findOne({ where: { id: req.params.urunId, onayli: true } });
    if (!urun) {
      return next();
    }
    const benimId = req.session.kullanici.id;

    const teslimAldi = await Siparis.findOne({ where: { urunId: urun.id, aliciId: benimId, durum: "teslim" } });
    if (!teslimAldi) {
      req.session.mesaj = { tur: "hata", metin: "Sadece teslim aldığınız ürünlere yorum yazabilirsiniz." };
      return res.redirect("/urun/" + urun.slug);
    }

    const puan = parseInt(req.body.puan);
    const puanGecerli = puan >= 1 && puan <= 5;
    if (!puanGecerli) {
      req.session.mesaj = { tur: "hata", metin: "Lütfen 1 ile 5 arasında bir puan seçin." };
      return res.redirect("/urun/" + urun.slug);
    }
    const metin = girdi.yazi(req.body.metin).slice(0, 2000);

    const eskiYorum = await Yorum.findOne({ where: { urunId: urun.id, kullaniciId: benimId } });
    if (eskiYorum) {
      await eskiYorum.update({ puan: puan, metin: metin });
    } else {
      await Yorum.create({ puan: puan, metin: metin, urunId: urun.id, kullaniciId: benimId });
    }
    await puanGuncelle(urun.id); // ortalama puanı yeniden hesapla
    req.session.mesaj = { tur: "basari", metin: "Yorumun kaydedildi, teşekkürler!" };
    res.redirect("/urun/" + urun.slug + "#yorumlar");
  } catch (hata) {
    next(hata);
  }
}

// Yorumu sadece yazan kişi ya da admin silebilir
async function yorumSil(req, res, next) {
  try {
    const yorum = await Yorum.findByPk(req.params.id, { include: Urun });
    const ben = req.session.kullanici;

    let silebilir = false;
    if (yorum && (yorum.kullaniciId == ben.id || ben.admin)) {
      silebilir = true;
    }

    if (silebilir) {
      await yorum.destroy();
      await puanGuncelle(yorum.urunId);
      req.session.mesaj = { tur: "basari", metin: "Yorum silindi." };
      return res.redirect("/urun/" + yorum.urun.slug);
    }
    res.redirect("/");
  } catch (hata) {
    next(hata);
  }
}

// ================= FAVORİ =================
// Kalp düğmesi fetch ile buraya POST atar (public/js/site.js), cevap JSON'dur.
async function favori(req, res, next) {
  try {
    const urun = await Urun.findOne({ where: { id: req.params.urunId, onayli: true } });
    if (!urun) {
      return res.status(404).json({ hata: "Ürün bulunamadı" });
    }
    const ben = await beniBul(req);
    // hasFavori / addFavori / removeFavori: belongsToMany ilişkisinin Sequelize'ın verdiği fonksiyonları
    const favorideMi = await ben.hasFavori(urun);   // ara tabloda (favori) satır var mı?
    if (favorideMi) {
      await ben.removeFavori(urun);   // varsa sil
    } else {
      await ben.addFavori(urun);      // yoksa ekle
    }
    res.json({ favori: !favorideMi });  // yeni durum: önceden favorideyse artık değil
  } catch (hata) {
    next(hata);
  }
}

async function favorilerim(req, res, next) {
  try {
    const ben = await beniBul(req);
    const urunler = await ben.getFavoriler({ where: { onayli: true }, include: [Kullanici] });
    res.render("hesap/favorilerim", { urunler: urunler });
  } catch (hata) {
    next(hata);
  }
}

// ================= HESAP BİLGİLERİM =================
// Teslimat bilgileri (alışverişte tekrar sorulmaz) ve mağaza bilgileri
async function bilgilerim(req, res, next) {
  try {
    const ben = await beniBul(req);
    res.render("hesap/bilgilerim", { ben: ben });
  } catch (hata) {
    next(hata);
  }
}

// Teslimat bilgilerinde sorun varsa hata mesajını, yoksa null döndürür.
// Alanlar boş bırakılabilir ama yazılmışsa ödeme sayfasındaki kurallar geçerli: ödemede bir daha kontrol edilmiyor.
function bilgiHatasi(form) {
  if (form.telefon != "" && !girdi.telefonMu(form.telefon)) {
    return "Telefon numarası 05xx xxx xx xx şeklinde olmalı.";
  }
  if (form.eposta != "" && !girdi.epostaMi(form.eposta)) {
    return "Geçerli bir e-posta adresi yazın (ornek@site.com).";
  }
  if (form.adSoyad != "" && form.adSoyad.length < 3) {
    return "Ad soyad en az 3 karakter olmalı.";
  }
  if (form.adres != "" && form.adres.length < 10) {
    return "Teslimat adresini açık yazın (en az 10 karakter).";
  }
  return null;
}

// Mağaza adı: mağazası yoksa bu formdan yazılamaz (başvuru gerekir).
// Mağazası varsa değiştirebilir ama boş bırakamaz ve başkasının adını alamaz.
// { hata } ya da { ad } döndürür.
async function yeniMagazaAdi(req, ben) {
  if (!ben.magazaAdi) {
    return { ad: ben.magazaAdi };
  }
  const yeniAd = girdi.yazi(req.body.magazaAdi).slice(0, 60);
  if (yeniAd.length < 3) {
    return { hata: "Mağaza adı en az 3 karakter olmalı." };
  }
  if (yeniAd === ben.magazaAdi) {
    return { ad: ben.magazaAdi };   // değişmedi
  }
  const alinmis = await magaza.magazaAdiAlinmis(yeniAd, ben.id);
  if (alinmis) {
    return { hata: "Bu mağaza adı başka bir üyede var." };
  }
  return { ad: yeniAd };
}

async function bilgilerimKaydet(req, res, next) {
  try {
    const ben = await beniBul(req);
    const form = {
      telefon: girdi.boslukSil(girdi.yazi(req.body.telefon)),
      eposta: girdi.yazi(req.body.eposta).toLowerCase().slice(0, 100),
      adSoyad: girdi.yazi(req.body.adSoyad).slice(0, 80),
      adres: girdi.yazi(req.body.adres).slice(0, 500),
    };

    const hata = bilgiHatasi(form);
    if (hata) {
      req.session.mesaj = { tur: "hata", metin: hata };
      return res.redirect("/hesap/bilgilerim");
    }

    const magazaSonucu = await yeniMagazaAdi(req, ben);
    if (magazaSonucu.hata) {
      req.session.mesaj = { tur: "hata", metin: magazaSonucu.hata };
      return res.redirect("/hesap/bilgilerim");
    }

    // Şehir ve hakkında mağaza sayfasında görünür; mağazası olmayanın formunda bu alanlar yok
    let sehir = ben.sehir;
    let hakkinda = ben.hakkinda;
    if (ben.magazaAdi) {
      sehir = girdi.yazi(req.body.sehir).slice(0, 40);
      hakkinda = girdi.yazi(req.body.hakkinda).slice(0, 1000);
    }

    await ben.update({
      adSoyad: form.adSoyad,
      telefon: form.telefon,
      eposta: form.eposta,
      adres: form.adres,
      magazaAdi: magazaSonucu.ad,
      sehir: sehir,
      hakkinda: hakkinda,
    });
    req.session.mesaj = { tur: "basari", metin: "Bilgilerin kaydedildi." };
    res.redirect("/hesap/bilgilerim");
  } catch (hata) {
    next(hata);
  }
}

module.exports = {
  magazaBasvuru: magazaBasvuru,
  magazaBasvuruGonder: magazaBasvuruGonder,
  urunlerim: urunlerim,
  urunFormu: urunFormu,
  urunKaydet: urunKaydet,
  urunSil: urunSil,
  siparislerim: siparislerim,
  gelenSiparisler: gelenSiparisler,
  siparisDurum: siparisDurum,
  mesajKutusu: mesajKutusu,
  mesajlar: mesajlar,
  mesajGonder: mesajGonder,
  yorumKaydet: yorumKaydet,
  yorumSil: yorumSil,
  favori: favori,
  favorilerim: favorilerim,
  bilgilerim: bilgilerim,
  bilgilerimKaydet: bilgilerimKaydet,
};
