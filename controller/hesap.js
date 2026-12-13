// ============================================================
//  controller/hesap.js - Üyelerin işlemleri
//  Ürünlerim, gelen siparişler, siparişlerim, yorum, favori, hesap bilgileri
//  Bu fonksiyonlara sadece giriş yapmış kullanıcılar ulaşabilir (routes/hesap.js -> isAuth)
// ============================================================
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Siparis = require("../models/siparis");
const Yorum = require("../models/yorum");
const Mesaj = require("../models/mesaj");
const Basvuru = require("../models/basvuru");
const kaydet = require("../helpers/kayit");
const { magazaAdiAlinmis } = require("../helpers/magaza");
const { Op } = require("sequelize");
const { benzersizSlug } = require("../helpers/slugfield");
const puanGuncelle = require("../helpers/puan");
const { dosyaSil, yukleneniSil } = require("../helpers/dosya");
const { yazi, tamSayi, epostaMi } = require("../helpers/girdi");

// ================= MAĞAZA BAŞVURUSU =================
// Üye mağaza adını kendisi yazıp satıcı olamaz: başvurur, admin onaylar (controller/admin.js -> basvuruOnayla).
exports.magazaBasvuru = async (req, res, next) => {
  try {
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    // En son başvurusu: bekliyor mu, reddedildi mi?
    const basvuru = await Basvuru.findOne({ where: { kullaniciId: ben.id }, order: [["createdAt", "DESC"], ["id", "DESC"]] });
    res.render("hesap/magaza-basvuru", { ben: ben, basvuru: basvuru, DURUMLAR: Basvuru.DURUMLAR, form: {} });
  } catch (hata) {
    next(hata);
  }
};

exports.magazaBasvuruGonder = async (req, res, next) => {
  try {
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    if (ben.magazaAdi) return res.redirect("/hesap/urunlerim");    // zaten mağazası var

    const bekleyen = await Basvuru.findOne({ where: { kullaniciId: ben.id, durum: "bekliyor" } });
    if (bekleyen) {
      req.session.mesaj = { tur: "uyari", metin: "Zaten onay bekleyen bir başvurun var." };
      return res.redirect("/hesap/magaza-basvuru");
    }

    const form = {
      magazaAdi: yazi(req.body.magazaAdi).slice(0, 60),
      sehir: yazi(req.body.sehir).slice(0, 40),
      hakkinda: yazi(req.body.hakkinda).slice(0, 1000),
    };
    let hata = null;
    if (form.magazaAdi.length < 3) hata = "Mağaza adı en az 3 karakter olmalı.";
    else if (form.hakkinda.length < 20) hata = "Kendini biraz anlat (en az 20 karakter): ne örüyorsun, ne kadar zamandır?";
    else if (await magazaAdiAlinmis(form.magazaAdi, ben.id)) hata = "Bu mağaza adı başka bir üyede var, başka bir ad seç.";
    if (hata) {
      const basvuru = await Basvuru.findOne({ where: { kullaniciId: ben.id }, order: [["createdAt", "DESC"], ["id", "DESC"]] });
      return res.render("hesap/magaza-basvuru", { ben: ben, basvuru: basvuru, DURUMLAR: Basvuru.DURUMLAR, form: form, hata: hata });
    }

    await Basvuru.create({ ...form, kullaniciId: ben.id });
    await kaydet(req, "magaza-basvuru", form.magazaAdi);
    req.session.mesaj = { tur: "basari", metin: "Başvurun alındı. Admin onaylayınca ürün ekleyebileceksin." };
    res.redirect("/hesap/magaza-basvuru");
  } catch (hata) {
    next(hata);
  }
};

// ================= ÜRÜNLERİM (satıcı) =================
exports.urunlerim = async (req, res, next) => {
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
};

// Hem "yeni ürün" hem "düzenle" aynı formu kullanır. Adreste :id varsa düzenleme.
exports.urunFormu = async (req, res, next) => {
  try {
    let urun = null;
    if (req.params.id) {
      urun = await Urun.findByPk(req.params.id);
      // Başkasının ürünüyse 404
      if (!urun || urun.kullaniciId != req.session.kullanici.id) return next();
    }
    const kategoriler = await Kategori.findAll({ order: [["ad", "ASC"]] });
    res.render("hesap/urun-formu", { urun: urun, kategoriler: kategoriler, IPLIKLER: Urun.IPLIKLER });
  } catch (hata) {
    next(hata);
  }
};

// Not: Dosya yüklenen formlarda (multipart) CSRF anahtarı adreste gelir: action="...?_csrf=..."
// Çünkü csurf, multer formu okumadan önce çalışır ve req.body henüz boştur.
// multer dosyayı controller'dan ÖNCE kaydeder. Bu yüzden form hatalı çıkarsa yukleneniSil(req) ile
// o dosyayı geri siliyoruz; yoksa klasörde kimsenin kullanmadığı resimler birikir.
exports.urunKaydet = async (req, res, next) => {
  try {
    const baslik = yazi(req.body.baslik);
    const aciklama = yazi(req.body.aciklama);
    const kategoriId = yazi(req.body.kategoriId);
    const fiyat = tamSayi(req.body.fiyat);   // sadece rakam: "12.99" ya da "1e3" kabul edilmez
    const stok = tamSayi(req.body.stok);

    // İplik sadece listedekilerden biri olabilir
    let iplik = yazi(req.body.iplik);
    if (!Urun.IPLIKLER.includes(iplik)) iplik = "Yün";

    // Hazırlanma süresi 1-60 gün arası
    let hazirlikGunu = tamSayi(req.body.hazirlikGunu);
    if (!(hazirlikGunu >= 1)) hazirlikGunu = 3;
    if (hazirlikGunu > 60) hazirlikGunu = 60;

    // Düzenleme mi?
    let urun = null;
    if (req.params.id) {
      urun = await Urun.findByPk(req.params.id);
      if (!urun || urun.kullaniciId != req.session.kullanici.id) {
        yukleneniSil(req);
        return next();
      }
    }
    let formAdresi = "/hesap/urun/yeni";
    if (urun) formAdresi = "/hesap/urun/" + urun.id + "/duzenle";

    // Kontroller
    const kategori = await Kategori.findByPk(kategoriId);
    let hata = null;
    if (baslik == "" || !kategori) hata = "Ürün adı ve kategori zorunlu.";
    else if (!(fiyat >= 1 && fiyat <= 1000000)) hata = "Fiyat 1 ile 1.000.000 ₺ arasında, kuruşsuz bir tam sayı olmalı.";
    else if (!(stok >= 0 && stok <= 9999)) hata = "Stok 0 ile 9999 arasında bir tam sayı olmalı.";
    else if (!urun && !req.file) hata = "Yeni ürün için bir resim seçmelisiniz (jpg, png, webp, gif, en fazla 5 MB).";
    else if (req.resimHatali) hata = "Seçtiğiniz dosya geçerli bir resim değil (jpg, png, webp, gif).";   // düzenlerken
    if (hata) {
      yukleneniSil(req);
      req.session.mesaj = { tur: "hata", metin: hata };
      return res.redirect(formAdresi);
    }

    const veri = {
      baslik: baslik.slice(0, 100),
      aciklama: aciklama.slice(0, 3000),
      fiyat: fiyat,
      stok: stok,
      kategoriId: kategori.id,
      iplik: iplik,
      hazirlikGunu: hazirlikGunu,
    };
    // Resim dosyası klasöre kaydedildi (multer), veritabanına sadece adresini yazıyoruz
    if (req.file) veri.resim = "/img/yuklenen/" + req.file.filename;

    const admin = req.session.kullanici.admin;
    if (urun) {
      const eskiResim = urun.resim;
      // Düzenlenen ürün admin değilse tekrar onaya düşer
      if (!admin) veri.onayli = false;
      await urun.update(veri);
      if (req.file) dosyaSil(eskiResim);   // resim değiştiyse eskisini klasörden sil
      req.session.mesaj = { tur: "basari", metin: "Ürün güncellendi." };
    } else {
      veri.slug = await benzersizSlug(Urun, baslik);
      veri.onayli = admin;   // admin eklerse hemen yayında, üye eklerse onay bekler
      veri.kullaniciId = req.session.kullanici.id;
      await Urun.create(veri);
      if (admin) {
        req.session.mesaj = { tur: "basari", metin: "Ürün yayınlandı." };
      } else {
        req.session.mesaj = { tur: "basari", metin: "Ürün eklendi. Yönetici onaylayınca mağazanda görünecek." };
      }
    }
    res.redirect("/hesap/urunlerim");
  } catch (hata) {
    yukleneniSil(req);
    next(hata);
  }
};

// Siparişi olan ürün silinmez, sadece satıştan kaldırılır (onayli = false).
// Yoksa alıcıların ödenmiş siparişleri de silinirdi (ürün-sipariş ilişkisi).
exports.urunSil = async (req, res, next) => {
  try {
    const urun = await Urun.findByPk(req.params.id);
    if (!urun || urun.kullaniciId != req.session.kullanici.id) return next();   // başkasının ürünü -> 404
    if (await Siparis.count({ where: { urunId: urun.id } })) {
      await urun.update({ onayli: false });
      req.session.mesaj = { tur: "uyari", metin: "Bu ürünün siparişleri var; silinmedi, satıştan kaldırıldı. Siparişler korunuyor." };
    } else {
      await urun.destroy();
      dosyaSil(urun.resim);   // yüklenmiş resmi klasörden de sil
      req.session.mesaj = { tur: "basari", metin: "Ürün silindi." };
    }
    res.redirect("/hesap/urunlerim");
  } catch (hata) {
    next(hata);
  }
};

// ================= SİPARİŞLER =================
// Alıcı olarak verdiğim siparişler
exports.siparislerim = async (req, res, next) => {
  try {
    const siparisler = await Siparis.findAll({
      where: { aliciId: req.session.kullanici.id },
      include: [Urun, { model: Kullanici, as: "satici" }],
      order: [["createdAt", "DESC"]],
    });
    // Hangi ürünlere zaten yorum yazmış ("Yorum yaz" / "Yorumunu düzenle" düğmesi için)
    const yorumlar = await Yorum.findAll({ where: { kullaniciId: req.session.kullanici.id } });
    const yorumlananlar = [];
    for (const y of yorumlar) yorumlananlar.push(y.urunId);
    const okunmamislar = await okunmamisSayilari(siparisler, req.session.kullanici.id);
    res.render("hesap/siparislerim", { siparisler: siparisler, yorumlananlar: yorumlananlar, okunmamislar: okunmamislar });
  } catch (hata) {
    next(hata);
  }
};

// Satıcı olarak bana gelen siparişler
exports.gelenSiparisler = async (req, res, next) => {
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
};

// Satıcı sipariş durumunu ilerletir: hazırlanıyor -> kargoda -> teslim
exports.siparisDurum = async (req, res, next) => {
  try {
    const siparis = await Siparis.findByPk(req.params.id);
    if (!siparis || siparis.saticiId != req.session.kullanici.id) return next();

    const yeniDurum = req.body.durum;
    // Sadece sıradaki duruma geçilebilir
    let dogruMu = false;
    if (siparis.durum == "hazirlaniyor" && yeniDurum == "kargoda") dogruMu = true;
    if (siparis.durum == "kargoda" && yeniDurum == "teslim") dogruMu = true;

    if (!dogruMu) {
      req.session.mesaj = { tur: "hata", metin: "Bu sipariş bu duruma geçirilemez." };
    } else {
      await siparis.update({ durum: yeniDurum });
      req.session.mesaj = { tur: "basari", metin: "Sipariş durumu: " + Siparis.DURUMLAR[yeniDurum].ad };
    }
    res.redirect("/hesap/gelen-siparisler");
  } catch (hata) {
    next(hata);
  }
};

// ================= MESAJLAR =================
// Her sipariş satırının altında alıcı ile satıcı yazışabilir.
// Misafir siparişinde alıcının hesabı olmadığı için mesajlaşma yok (satıcı telefonla ulaşır).

// Sipariş listelerinde "Mesajlar (2)" yazmak için: { siparisId: okunmamış mesaj sayısı }
async function okunmamisSayilari(siparisler, benimId) {
  const idler = [];
  for (const s of siparisler) idler.push(s.id);
  const mesajlar = await Mesaj.findAll({
    where: { siparisId: idler, okundu: false, gonderenId: { [Op.ne]: benimId } },   // siparisId: dizi -> IN (...)
  });
  const sayilar = {};
  for (const m of mesajlar) sayilar[m.siparisId] = (sayilar[m.siparisId] || 0) + 1;
  return sayilar;
}

// Bu siparişin yazışmasını açabilir mi? Sadece siparişin alıcısı ve satıcısı. Değilse null.
async function konusmaSiparisi(req) {
  const siparis = await Siparis.findByPk(req.params.id, {
    include: [Urun, { model: Kullanici, as: "alici" }, { model: Kullanici, as: "satici" }],
  });
  if (!siparis) return null;
  const benimId = req.session.kullanici.id;
  if (siparis.aliciId != benimId && siparis.saticiId != benimId) return null;
  return siparis;
}

// Mesaj kutusu: içinde mesaj olan bütün siparişlerim (alıcı ya da satıcı olarak), en son yazılan en üstte
exports.mesajKutusu = async (req, res, next) => {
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
    for (const s of siparisler) {
      // Mesajları zamana göre sırala, sonuncusunu ve okunmamışları bul
      s.mesajlar.sort((a, b) => a.createdAt - b.createdAt);
      const son = s.mesajlar[s.mesajlar.length - 1];
      let okunmamis = 0;
      for (const m of s.mesajlar) if (!m.okundu && m.gonderenId != benimId) okunmamis++;
      const karsiTaraf = s.aliciId == benimId ? s.satici : s.alici;
      konusmalar.push({ siparis: s, son: son, okunmamis: okunmamis, karsiTaraf: karsiTaraf, benAliciyim: s.aliciId == benimId });
    }
    konusmalar.sort((a, b) => b.son.createdAt - a.son.createdAt);
    res.render("hesap/mesaj-kutusu", { konusmalar: konusmalar });
  } catch (hata) {
    next(hata);
  }
};

// Bir siparişin yazışması
exports.mesajlar = async (req, res, next) => {
  try {
    const siparis = await konusmaSiparisi(req);
    if (!siparis) return next();   // başkasının siparişi ya da yok -> 404
    const benimId = req.session.kullanici.id;

    // Karşı tarafın yazdığı okunmamış mesajları "okundu" yap (rozet sayısı düşer)
    await Mesaj.update(
      { okundu: true },
      { where: { siparisId: siparis.id, okundu: false, gonderenId: { [Op.ne]: benimId } } }
    );
    const mesajlar = await Mesaj.findAll({
      where: { siparisId: siparis.id },
      include: { model: Kullanici, as: "gonderen" },
      order: [["createdAt", "ASC"]],   // eskiden yeniye, sohbet gibi
    });
    const benAliciyim = siparis.aliciId == benimId;
    res.render("hesap/mesajlar", {
      siparis: siparis,
      mesajlar: mesajlar,
      benAliciyim: benAliciyim,
      karsiTaraf: benAliciyim ? siparis.satici : siparis.alici,   // misafir siparişinde alici null
    });
  } catch (hata) {
    next(hata);
  }
};

exports.mesajGonder = async (req, res, next) => {
  try {
    const siparis = await konusmaSiparisi(req);
    if (!siparis) return next();
    if (!siparis.aliciId) {
      req.session.mesaj = { tur: "hata", metin: "Misafir siparişlerinde mesajlaşma yok, alıcıya telefonla ulaşabilirsin." };
      return res.redirect("/hesap/siparis/" + siparis.id + "/mesajlar");
    }
    const metin = yazi(req.body.metin).replace(/\r\n/g, "\n");   // tarayıcı satır sonunu 2 karakter gönderir, 1 sayalım
    if (metin.length < 1 || metin.length > 1000) {
      req.session.mesaj = { tur: "hata", metin: "Mesaj 1-1000 karakter olmalı." };
    } else {
      await Mesaj.create({ metin: metin, siparisId: siparis.id, gonderenId: req.session.kullanici.id });
    }
    res.redirect("/hesap/siparis/" + siparis.id + "/mesajlar#son");
  } catch (hata) {
    next(hata);
  }
};

// ================= YORUM =================
// Sadece ürünü teslim almış üye yorum yazabilir. Daha önce yazdıysa güncellenir.
exports.yorumKaydet = async (req, res, next) => {
  try {
    // Satıştan kalkmış (onaysız) ürüne yorum yazılmaz: ürün sayfası zaten 404 olur
    const urun = await Urun.findOne({ where: { id: req.params.urunId, onayli: true } });
    if (!urun) return next();
    const benimId = req.session.kullanici.id;

    const teslimAldi = await Siparis.findOne({ where: { urunId: urun.id, aliciId: benimId, durum: "teslim" } });
    if (!teslimAldi) {
      req.session.mesaj = { tur: "hata", metin: "Sadece teslim aldığınız ürünlere yorum yazabilirsiniz." };
      return res.redirect("/urun/" + urun.slug);
    }
    const puan = parseInt(req.body.puan);
    if (!(puan >= 1 && puan <= 5)) {
      req.session.mesaj = { tur: "hata", metin: "Lütfen 1 ile 5 arasında bir puan seçin." };
      return res.redirect("/urun/" + urun.slug);
    }
    const metin = yazi(req.body.metin).slice(0, 2000);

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
};

// Yorumu sadece yazan kişi ya da admin silebilir
exports.yorumSil = async (req, res, next) => {
  try {
    const yorum = await Yorum.findByPk(req.params.id, { include: Urun });
    const ben = req.session.kullanici;
    if (yorum && (yorum.kullaniciId == ben.id || ben.admin)) {
      await yorum.destroy();
      await puanGuncelle(yorum.urunId);
      req.session.mesaj = { tur: "basari", metin: "Yorum silindi." };
      return res.redirect("/urun/" + yorum.urun.slug);
    }
    res.redirect("/");
  } catch (hata) {
    next(hata);
  }
};

// ================= FAVORİ =================
// Kalp düğmesi fetch ile buraya POST atar (public/js/site.js), cevap JSON'dur.
exports.favori = async (req, res, next) => {
  try {
    const urun = await Urun.findOne({ where: { id: req.params.urunId, onayli: true } });
    if (!urun) return res.status(404).json({ hata: "Ürün bulunamadı" });
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    const favorideMi = await ben.hasFavori(urun);   // ara tabloda (favori) satır var mı?
    if (favorideMi) {
      await ben.removeFavori(urun);   // varsa sil
    } else {
      await ben.addFavori(urun);      // yoksa ekle
    }
    res.json({ favori: !favorideMi });
  } catch (hata) {
    next(hata);
  }
};

exports.favorilerim = async (req, res, next) => {
  try {
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    const urunler = await ben.getFavoriler({ where: { onayli: true }, include: [Kullanici] });
    res.render("hesap/favorilerim", { urunler: urunler });
  } catch (hata) {
    next(hata);
  }
};

// ================= HESAP BİLGİLERİM =================
// Teslimat bilgileri (alışverişte tekrar sorulmaz) ve mağaza bilgileri
exports.bilgilerim = async (req, res, next) => {
  try {
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    res.render("hesap/bilgilerim", { ben: ben });
  } catch (hata) {
    next(hata);
  }
};

exports.bilgilerimKaydet = async (req, res, next) => {
  try {
    const ben = await Kullanici.findByPk(req.session.kullanici.id);
    const telefon = yazi(req.body.telefon).replace(/\s/g, "");
    const eposta = yazi(req.body.eposta).toLowerCase().slice(0, 100);
    if (telefon != "" && !/^0?5\d{9}$/.test(telefon)) {
      req.session.mesaj = { tur: "hata", metin: "Telefon numarası 05xx xxx xx xx şeklinde olmalı." };
      return res.redirect("/hesap/bilgilerim");
    }
    if (eposta != "" && !epostaMi(eposta)) {
      req.session.mesaj = { tur: "hata", metin: "Geçerli bir e-posta adresi yazın (ornek@site.com)." };
      return res.redirect("/hesap/bilgilerim");
    }
    // Boş bırakılabilir ama yazılmışsa ödeme sayfasındaki kurallar geçerli: ödemede bir daha kontrol edilmiyor
    const adSoyad = yazi(req.body.adSoyad).slice(0, 80);
    const adres = yazi(req.body.adres).slice(0, 500);
    if ((adSoyad != "" && adSoyad.length < 3) || (adres != "" && adres.length < 10)) {
      req.session.mesaj = { tur: "hata", metin: adSoyad != "" && adSoyad.length < 3 ? "Ad soyad en az 3 karakter olmalı." : "Teslimat adresini açık yazın (en az 10 karakter)." };
      return res.redirect("/hesap/bilgilerim");
    }
    // Mağaza adı: mağazası yoksa bu formdan yazılamaz (başvuru gerekir).
    // Mağazası varsa değiştirebilir ama boş bırakamaz ve başkasının adını alamaz.
    let magazaAdi = ben.magazaAdi;
    if (ben.magazaAdi) {
      const yeniAd = yazi(req.body.magazaAdi).slice(0, 60);
      if (yeniAd.length < 3) {
        req.session.mesaj = { tur: "hata", metin: "Mağaza adı en az 3 karakter olmalı." };
        return res.redirect("/hesap/bilgilerim");
      }
      if (yeniAd !== ben.magazaAdi) {
        if (await magazaAdiAlinmis(yeniAd, ben.id)) {
          req.session.mesaj = { tur: "hata", metin: "Bu mağaza adı başka bir üyede var." };
          return res.redirect("/hesap/bilgilerim");
        }
        magazaAdi = yeniAd;
      }
    }
    await ben.update({
      adSoyad: adSoyad,
      telefon: telefon,
      eposta: eposta,
      adres: adres,
      magazaAdi: magazaAdi,
      // Şehir ve hakkında mağaza sayfasında görünür; mağazası olmayanın formunda bu alanlar yok
      sehir: ben.magazaAdi ? yazi(req.body.sehir).slice(0, 40) : ben.sehir,
      hakkinda: ben.magazaAdi ? yazi(req.body.hakkinda).slice(0, 1000) : ben.hakkinda,
    });
    req.session.mesaj = { tur: "basari", metin: "Bilgilerin kaydedildi." };
    res.redirect("/hesap/bilgilerim");
  } catch (hata) {
    next(hata);
  }
};
