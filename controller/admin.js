// ============================================================
//  controller/admin.js - Admin paneli
//  Bu fonksiyonlara sadece adminler ulaşabilir (routes/admin.js -> isAdmin)
// ============================================================
const { fn, col, Op, where } = require("sequelize");
const bcrypt = require("bcrypt");
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Rol = require("../models/rol");
const Siparis = require("../models/siparis");
const Yorum = require("../models/yorum");
const Duyuru = require("../models/duyuru");
const Soru = require("../models/soru");
const Galeri = require("../models/galeri");
const Kayit = require("../models/kayit");
const Basvuru = require("../models/basvuru");
const { magazaAdiAlinmis } = require("../helpers/magaza");
const { benzersizSlug } = require("../helpers/slugfield");
const kaydet = require("../helpers/kayit");
const eposta = require("../helpers/eposta");
const { dosyaSil, yukleneniSil } = require("../helpers/dosya");
const { yazi } = require("../helpers/girdi");
const db = require("../data/db");

// ---------- Özet ----------
exports.panel = async (req, res, next) => {
  try {
    const sayilar = {
      urun: await Urun.count({ where: { onayli: true } }),
      bekleyen: await Urun.count({ where: { onayli: false } }),
      kullanici: await Kullanici.count(),
      siparis: await Siparis.count(),
      teslim: await Siparis.count({ where: { durum: "teslim" } }),
      // Bütün satışların toplam tutarı (SUM). Ödeme alışverişte yapıldığı için hepsi satış sayılır.
      ciro: (await Siparis.sum("toplam")) || 0,
      yorum: await Yorum.count(),
      cevapsiz: await Soru.count({ where: { cevap: null } }),
      // Ara tablo (favori) Sequelize tarafından oluşturuldu, db.models içinden sayılır
      favori: await db.models.favori.count(),
    };
    // Durumlara göre sipariş sayıları: GROUP BY durum
    const durumlar = await Siparis.findAll({ attributes: ["durum", [fn("COUNT", col("id")), "sayi"]], group: ["durum"], raw: true });
    const populer = await Urun.findAll({ where: { onayli: true }, include: Kullanici, order: [["goruntulenme", "DESC"]], limit: 5 });
    res.render("admin/panel", { sayilar, durumlar, populer });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Ürünler: onay bekleyenler + yayındakiler ----------
exports.urunler = async (req, res, next) => {
  try {
    const bekleyenler = await Urun.findAll({ where: { onayli: false }, include: [Kullanici, Kategori], order: [["id", "ASC"]] });
    const urunler = await Urun.findAll({ where: { onayli: true }, include: [Kullanici, Kategori], order: [["id", "DESC"]] });
    res.render("admin/urunler", { bekleyenler, urunler });
  } catch (hata) {
    next(hata);
  }
};

exports.urunOnayla = async (req, res, next) => {
  try {
    const urun = await Urun.findByPk(req.params.id, { include: { model: Kullanici, include: Rol } });
    if (urun && hesapTuru(urun.kullanici) === "uye") {
      // Mağazası kapatılmış: önce kişi tekrar başvurup onay almalı, yoksa mağazasız satış olurdu
      req.session.mesaj = { tur: "hata", metin: "Satıcının mağazası kapalı; mağazası yeniden açılmadan ürünü yayınlanamaz." };
    } else if (urun) {
      await urun.update({ onayli: true });
      await kaydet(req, "urun-onay", urun.baslik);
      req.session.mesaj = { tur: "basari", metin: "Ürün onaylandı ve yayınlandı." };
    }
    res.redirect("/admin/urunler");
  } catch (hata) {
    next(hata);
  }
};

// Siparişi olan ürün silinmez, sadece satıştan kaldırılır: yoksa alıcıların ödenmiş siparişleri de silinirdi.
exports.urunSil = async (req, res, next) => {
  try {
    const urun = await Urun.findByPk(req.params.id);
    if (urun) {
      if (await Siparis.count({ where: { urunId: urun.id } })) {
        await urun.update({ onayli: false });
        await kaydet(req, "urun-sil", urun.baslik + " (siparişi olduğu için satıştan kaldırıldı)");
        req.session.mesaj = { tur: "uyari", metin: "Bu ürünün siparişleri var; silinmedi, satıştan kaldırıldı. Siparişler korunuyor." };
      } else {
        await urun.destroy();     // yorumları da silinir (CASCADE)
        dosyaSil(urun.resim);     // yüklenmiş resmi klasörden de sil
        await kaydet(req, "urun-sil", urun.baslik);
        req.session.mesaj = { tur: "basari", metin: "Ürün silindi." };
      }
    }
    res.redirect("/admin/urunler");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Kategoriler ----------
exports.kategoriler = async (req, res, next) => {
  try {
    const kategoriler = await Kategori.findAll({ order: [["id", "ASC"]] });
    for (const k of kategoriler) k.urunSayisi = await Urun.count({ where: { kategoriId: k.id } });
    res.render("admin/kategoriler", { kategoriler });
  } catch (hata) {
    next(hata);
  }
};

exports.kategoriEkle = async (req, res, next) => {
  try {
    const ad = yazi(req.body.ad).slice(0, 50);   // önce kes, sonra slug üret (adres de 50 karakterden uzun olmasın)
    const ikon = /^[a-z0-9-]{1,40}$/.test(yazi(req.body.ikon)) ? yazi(req.body.ikon) : "bag-heart"; // Bootstrap Icons adı
    if (!ad) {
      req.session.mesaj = { tur: "hata", metin: "Kategori adı boş olamaz." };
    } else if ((await Kategori.findAll()).some((k) => k.ad.toLocaleLowerCase("tr") === ad.toLocaleLowerCase("tr"))) {   // "amigurumi" = "Amigurumi"
      req.session.mesaj = { tur: "hata", metin: '"' + ad + '" adında bir kategori zaten var.' };
    } else {
      const slug = await benzersizSlug(Kategori, ad);
      await Kategori.create({ ad: ad, ikon: ikon, slug: slug });
      await kaydet(req, "kategori-ekle", ad);
      req.session.mesaj = { tur: "basari", metin: '"' + ad + '" kategorisi eklendi: /kategori/' + slug };
    }
    res.redirect("/admin/kategoriler");
  } catch (hata) {
    next(hata);
  }
};

// İçinde ürün olan kategori silinemez (ürünler kategorisiz kalmasın)
exports.kategoriSil = async (req, res, next) => {
  try {
    const kategori = await Kategori.findByPk(req.params.id);
    if (!kategori) {
      req.session.mesaj = { tur: "hata", metin: "Kategori bulunamadı." };
    } else if (await Urun.count({ where: { kategoriId: kategori.id } })) {
      req.session.mesaj = { tur: "hata", metin: "Bu kategoride ürün var, önce ürünleri başka kategoriye taşıyın." };
    } else {
      await kategori.destroy();
      await kaydet(req, "kategori-sil", kategori.ad);
      req.session.mesaj = { tur: "basari", metin: "Kategori silindi." };
    }
    res.redirect("/admin/kategoriler");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Siparişler: bütün siparişlere genel bakış ----------
exports.siparisler = async (req, res, next) => {
  try {
    const siparisler = await Siparis.findAll({
      include: [Urun, { model: Kullanici, as: "alici" }, { model: Kullanici, as: "satici" }],
      order: [["createdAt", "DESC"]],
    });
    res.render("admin/siparisler", { siparisler });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Duyurular ----------
exports.duyurular = async (req, res, next) => {
  try {
    const duyurular = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
    res.render("admin/duyurular", { duyurular });
  } catch (hata) {
    next(hata);
  }
};

exports.duyuruEkle = async (req, res, next) => {
  try {
    // yazi(): boşluktan oluşan başlık da "boş" sayılır
    const baslik = yazi(req.body.baslik);
    const icerik = yazi(req.body.icerik);
    if (!baslik || !icerik) {
      req.session.mesaj = { tur: "hata", metin: "Başlık ve içerik zorunlu." };
    } else if (baslik.length > 150 || icerik.length > 5000) {
      req.session.mesaj = { tur: "hata", metin: "Başlık en fazla 150, içerik en fazla 5000 karakter olabilir." };
    } else {
      await Duyuru.create({ baslik, icerik, slug: await benzersizSlug(Duyuru, baslik) });
      await kaydet(req, "duyuru-ekle", baslik);
      req.session.mesaj = { tur: "basari", metin: "Duyuru yayınlandı." };
    }
    res.redirect("/admin/duyurular");
  } catch (hata) {
    next(hata);
  }
};

exports.duyuruSil = async (req, res, next) => {
  try {
    const duyuru = await Duyuru.findByPk(req.params.id);
    if (duyuru) {
      await duyuru.destroy();
      await kaydet(req, "duyuru-sil", duyuru.baslik);
      req.session.mesaj = { tur: "basari", metin: "Duyuru silindi." };
    }
    res.redirect("/admin/duyurular");
  } catch (hata) {
    next(hata);
  }
};

// ---------- S.S.S. ----------
exports.sss = async (req, res, next) => {
  try {
    // Önce cevapsızlar, sonra yenileri
    const sorular = await Soru.findAll({ order: [["yayinda", "ASC"], ["id", "DESC"]] });
    res.render("admin/sss", { sorular });
  } catch (hata) {
    next(hata);
  }
};

exports.soruCevapla = async (req, res, next) => {
  try {
    const cevap = yazi(req.body.cevap).slice(0, 2000);
    const soru = await Soru.findByPk(req.params.id);
    if (!cevap) {
      req.session.mesaj = { tur: "hata", metin: "Cevap boş olamaz." };
    } else if (soru) {
      await soru.update({ cevap, yayinda: true });
      await kaydet(req, "soru-cevap", soru.soru);
      req.session.mesaj = { tur: "basari", metin: "Cevap yayınlandı." };
    }
    res.redirect("/admin/sss");
  } catch (hata) {
    next(hata);
  }
};

exports.soruSil = async (req, res, next) => {
  try {
    const soru = await Soru.findByPk(req.params.id);
    if (soru) {
      await soru.destroy();
      await kaydet(req, "soru-sil", soru.soru);
      req.session.mesaj = { tur: "basari", metin: "Soru silindi." };
    }
    res.redirect("/admin/sss");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Galeri ----------
exports.galeri = async (req, res, next) => {
  try {
    const resimler = await Galeri.findAll({ include: Kullanici, order: [["id", "DESC"]] });
    // Fotoğrafın bağlanabileceği örgücüler: mağaza adı olan üyeler
    const orgucular = await Kullanici.findAll({ where: { magazaAdi: { [Op.ne]: null } }, order: [["magazaAdi", "ASC"]] });
    res.render("admin/galeri", { resimler, orgucular, ALBUMLER: Galeri.ALBUMLER });
  } catch (hata) {
    next(hata);
  }
};

exports.galeriEkle = async (req, res, next) => {
  try {
    // Albüm listede yoksa resim eklenmez. Örgücü sadece mağazası olan bir üye olabilir.
    const album = yazi(req.body.album);
    let kullaniciId = null;
    if (yazi(req.body.kullaniciId)) {
      const orgucu = await Kullanici.findOne({ where: { id: yazi(req.body.kullaniciId), magazaAdi: { [Op.ne]: null } } });
      if (orgucu) kullaniciId = orgucu.id;
    }

    if (!req.file) {
      req.session.mesaj = { tur: "hata", metin: "Geçerli bir resim seçin (jpg, png, webp, gif)." };
    } else if (!Galeri.ALBUMLER.includes(album)) {
      yukleneniSil(req);   // multer dosyayı kaydetmişti, boşta kalmasın
      req.session.mesaj = { tur: "hata", metin: "Bir albüm seçin." };
    } else {
      const aciklama = yazi(req.body.aciklama).slice(0, 100);
      await Galeri.create({
        resim: "/img/yuklenen/" + req.file.filename,   // dosya klasörde, veritabanında sadece adresi
        aciklama: aciklama,
        album: album,
        kullaniciId: kullaniciId,
      });
      await kaydet(req, "galeri-ekle", album + ": " + (aciklama || req.file.originalname));
      req.session.mesaj = { tur: "basari", metin: "Resim \"" + album + "\" albümüne eklendi." };
    }
    res.redirect("/admin/galeri");
  } catch (hata) {
    next(hata);
  }
};

exports.galeriSil = async (req, res, next) => {
  try {
    const resim = await Galeri.findByPk(req.params.id);
    if (resim) {
      await resim.destroy();   // önce veritabanındaki satır
      dosyaSil(resim.resim);   // sonra klasördeki dosya (helpers/dosya.js)
      await kaydet(req, "galeri-sil", resim.album + ": " + (resim.aciklama || resim.resim));
      req.session.mesaj = { tur: "basari", metin: "Resim silindi." };
    }
    res.redirect("/admin/galeri");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Mağaza başvuruları
// Üye başvurur (controller/hesap.js), admin burada onaylar ya da nedenini yazıp reddeder.
exports.basvurular = async (req, res, next) => {
  try {
    const bekleyenler = await Basvuru.findAll({ where: { durum: "bekliyor" }, include: Kullanici, order: [["createdAt", "ASC"]] });
    const sonuclananlar = await Basvuru.findAll({
      where: { durum: { [Op.ne]: "bekliyor" } }, include: Kullanici, order: [["updatedAt", "DESC"]], limit: 20,
    });
    res.render("admin/basvurular", { bekleyenler: bekleyenler, sonuclananlar: sonuclananlar, DURUMLAR: Basvuru.DURUMLAR });
  } catch (hata) {
    next(hata);
  }
};

exports.basvuruOnayla = async (req, res, next) => {
  try {
    const basvuru = await Basvuru.findOne({ where: { id: req.params.id, durum: "bekliyor" }, include: Kullanici });
    if (!basvuru || !basvuru.kullanici) {
      req.session.mesaj = { tur: "hata", metin: "Başvuru bulunamadı ya da zaten sonuçlandı." };
      return res.redirect("/admin/basvurular");
    }
    if (await magazaAdiAlinmis(basvuru.magazaAdi, basvuru.kullaniciId)) {
      req.session.mesaj = { tur: "hata", metin: "Bu mağaza adı bu arada başka bir üyeye verilmiş; başvuruyu nedenini yazıp reddedin." };
      return res.redirect("/admin/basvurular");
    }
    // İki tablo birlikte değişiyor: ya ikisi de olur ya hiçbiri (transaction)
    await db.transaction(async (t) => {
      await basvuru.kullanici.update({ magazaAdi: basvuru.magazaAdi, sehir: basvuru.sehir, hakkinda: basvuru.hakkinda }, { transaction: t });
      await basvuru.update({ durum: "onaylandi" }, { transaction: t });
    });
    await kaydet(req, "magaza-onay", basvuru.magazaAdi + " (" + basvuru.kullanici.kullaniciAdi + ")");
    if (basvuru.kullanici.eposta) {
      eposta.gonder(basvuru.kullanici.eposta, "Mağazan açıldı",
        "Merhaba " + basvuru.kullanici.kullaniciAdi + ",\n\n\"" + basvuru.magazaAdi + "\" mağazan onaylandı. Artık ürün ekleyebilirsin.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: basvuru.magazaAdi + " mağazası açıldı." };
    res.redirect("/admin/basvurular");
  } catch (hata) {
    next(hata);
  }
};

exports.basvuruReddet = async (req, res, next) => {
  try {
    const basvuru = await Basvuru.findOne({ where: { id: req.params.id, durum: "bekliyor" }, include: Kullanici });
    const cevap = yazi(req.body.cevap).slice(0, 300);
    if (!basvuru) {
      req.session.mesaj = { tur: "hata", metin: "Başvuru bulunamadı ya da zaten sonuçlandı." };
      return res.redirect("/admin/basvurular");
    }
    if (!cevap) {
      req.session.mesaj = { tur: "hata", metin: "Reddederken nedenini yazın; üye başvuru sayfasında görür." };
      return res.redirect("/admin/basvurular");
    }
    await basvuru.update({ durum: "reddedildi", cevap: cevap });
    const ad = basvuru.kullanici ? basvuru.kullanici.kullaniciAdi : "?";
    await kaydet(req, "magaza-red", basvuru.magazaAdi + " (" + ad + "): " + cevap);
    if (basvuru.kullanici && basvuru.kullanici.eposta) {
      eposta.gonder(basvuru.kullanici.eposta, "Mağaza başvurun hakkında",
        "Merhaba " + ad + ",\n\n\"" + basvuru.magazaAdi + "\" başvurun şu nedenle onaylanmadı:\n" + cevap + "\n\nDüzeltip tekrar başvurabilirsin.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: "Başvuru reddedildi." };
    res.redirect("/admin/basvurular");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Kullanıcılar ve yetkiler ----------
// Üç tür hesap var:
//   Üye            -> alışveriş yapar (rol: Üye)
//   Mağaza sahibi  -> Üye + admin onaylı mağaza adı (magazaAdi dolu), ürün ekleyebilir
//   Admin          -> yönetim paneline girer (rol: Admin)
// Üyeler mağaza açmak için başvurur (/admin/basvurular). Admin burada ayrıca:
//   yeni hesap açabilir, birini admin yapabilir / adminliğini alabilir, mağaza yetkisini geri alabilir.
const TURLER = { uye: "Üye", satici: "Mağaza sahibi", admin: "Admin" };

function hesapTuru(k) {
  if (k.rol && k.rol.ad === "Admin") return "admin";
  return k.magazaAdi ? "satici" : "uye";
}

// Sayfayı çizer. Form hatalıysa yazılanlar kaybolmasın diye form ve hata da gönderilir.
async function kullaniciSayfasi(req, res, form, hata) {
  let tur = "";
  if (Object.hasOwn(TURLER, yazi(req.query.tur))) tur = req.query.tur;   // ?tur=satici ile süzme

  const hepsi = await Kullanici.findAll({ include: Rol, order: [["id", "ASC"]] });
  const sayilar = { uye: 0, satici: 0, admin: 0 };
  const kullanicilar = [];
  for (const k of hepsi) {
    k.tur = hesapTuru(k);
    sayilar[k.tur]++;
    if (tur && k.tur !== tur) continue;
    k.urunSayisi = await Urun.count({ where: { kullaniciId: k.id } });
    k.siparisSayisi = await Siparis.count({ where: { aliciId: k.id } });
    kullanicilar.push(k);
  }
  res.status(hata ? 400 : 200).render("admin/kullanicilar", {
    kullanicilar: kullanicilar, sayilar: sayilar, toplam: hepsi.length, tur: tur, TURLER: TURLER,
    form: form || { tur: "uye" }, hata: hata || null,
  });
}

exports.kullanicilar = async (req, res, next) => {
  try {
    await kullaniciSayfasi(req, res);
  } catch (hata) {
    next(hata);
  }
};

// Yeni hesap. Kayıt sayfasındaki kurallar geçerli; "Mağaza sahibi" seçilirse mağaza adı da gerekir
// (admin kendisi açtığı için başvuru beklemez).
exports.kullaniciEkle = async (req, res, next) => {
  try {
    const form = {
      kullaniciAdi: yazi(req.body.kullaniciAdi),
      eposta: yazi(req.body.eposta).slice(0, 100),
      tur: Object.hasOwn(TURLER, yazi(req.body.tur)) ? req.body.tur : "uye",
      magazaAdi: yazi(req.body.magazaAdi).slice(0, 60),
      sehir: yazi(req.body.sehir).slice(0, 40),
    };
    const sifre = typeof req.body.sifre === "string" ? req.body.sifre : "";

    let hata = null;
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(form.kullaniciAdi)) hata = "Kullanıcı adı 3-20 karakter olmalı (harf, rakam, _).";
    else if (sifre.trim().length < 6) hata = "Şifre en az 6 karakter olmalı.";
    else if (form.eposta && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.eposta)) hata = "E-posta adresi geçersiz.";
    else if (form.tur === "satici" && form.magazaAdi.length < 3) hata = "Mağaza sahibi için mağaza adı yazın (en az 3 karakter).";
    // "Can" varken "can" açılamasın (giriş de büyük/küçük harfe bakmıyor)
    else if (await Kullanici.findOne({ where: where(fn("lower", col("kullaniciAdi")), form.kullaniciAdi.toLowerCase()) })) hata = "Bu kullanıcı adı alınmış.";
    else if (form.tur === "satici" && await magazaAdiAlinmis(form.magazaAdi, 0)) hata = "Bu mağaza adı başka bir üyede var.";
    if (hata) return kullaniciSayfasi(req, res, form, hata);

    await Kullanici.create({
      kullaniciAdi: form.kullaniciAdi,
      sifre: await bcrypt.hash(sifre, 10),
      eposta: form.eposta || null,
      rolId: form.tur === "admin" ? 1 : 2,        // 1 = Admin, 2 = Üye (models/dummy-data.js)
      magazaAdi: form.tur === "satici" ? form.magazaAdi : null,
      sehir: form.tur === "satici" ? (form.sehir || null) : null,
    });
    await kaydet(req, "kullanici-ekle", form.kullaniciAdi + " (" + TURLER[form.tur] + ")");
    if (form.eposta) {
      // Şifre e-postayla gönderilmez; yönetici kişiye kendisi iletir, kişi "Şifremi unuttum" ile değiştirir
      eposta.gonder(form.eposta, "İlmek hesabın açıldı",
        "Merhaba " + form.kullaniciAdi + ",\n\nYönetici senin için bir İlmek hesabı açtı (" + TURLER[form.tur] + ").\n" +
        "Şifreni yöneticiden al. Değiştirmek istersen giriş sayfasındaki \"Şifremi unuttum\" bağlantısını kullan.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: form.kullaniciAdi + " hesabı açıldı (" + TURLER[form.tur] + ")." };
    res.redirect("/admin/kullanicilar");
  } catch (hata) {
    next(hata);
  }
};

// Admin yap / Üye yap. Admin kendi yetkisini değiştiremez: böylece panelde en az bir admin hep kalır.
// Yetki değişince kişinin oturum sürümü artar, açık oturumu kapanır; tekrar girince yeni yetkisiyle girer.
exports.rolDegistir = async (req, res, next) => {
  try {
    const kisi = await Kullanici.findByPk(req.params.id, { include: Rol });
    const yeniRol = req.body.rol === "admin" ? 1 : 2;
    if (!kisi) {
      req.session.mesaj = { tur: "hata", metin: "Kullanıcı bulunamadı." };
    } else if (kisi.id === req.session.kullanici.id) {
      req.session.mesaj = { tur: "hata", metin: "Kendi yetkini değiştiremezsin; başka bir admin değiştirebilir." };
    } else if (kisi.rolId === yeniRol) {
      req.session.mesaj = { tur: "uyari", metin: kisi.kullaniciAdi + " zaten " + (yeniRol === 1 ? "admin" : "üye") + "." };
    } else {
      await kisi.update({ rolId: yeniRol, oturumSurumu: kisi.oturumSurumu + 1 });
      const ne = yeniRol === 1 ? "admin yapıldı" : "adminliği alındı";
      await kaydet(req, "yetki-degis", kisi.kullaniciAdi + " " + ne);
      req.session.mesaj = { tur: "basari", metin: kisi.kullaniciAdi + " " + ne + ". Açık oturumu kapandı, tekrar girince yeni yetkisiyle girer." };
    }
    res.redirect("/admin/kullanicilar");
  } catch (hata) {
    next(hata);
  }
};

// Mağaza yetkisini geri al: mağaza adı silinir, ürünleri yayından kalkar (onaysız olur).
// Kişi üye olarak kalır; isterse tekrar başvurur, onaylanırsa ürünlerini admin yeniden onaylar.
exports.magazaKapat = async (req, res, next) => {
  try {
    const kisi = await Kullanici.findByPk(req.params.id);
    const neden = yazi(req.body.neden).slice(0, 300);
    if (!kisi || !kisi.magazaAdi) {
      req.session.mesaj = { tur: "hata", metin: "Bu kullanıcının mağazası yok." };
      return res.redirect("/admin/kullanicilar");
    }
    if (!neden) {
      req.session.mesaj = { tur: "hata", metin: "Mağaza yetkisini alırken nedenini yazın; kişiye e-postayla gider." };
      return res.redirect("/admin/kullanicilar");
    }
    const magazaAdi = kisi.magazaAdi;
    let kalkan = 0;
    await db.transaction(async (t) => {
      [kalkan] = await Urun.update({ onayli: false }, { where: { kullaniciId: kisi.id, onayli: true }, transaction: t });
      await kisi.update({ magazaAdi: null }, { transaction: t });
    });
    await kaydet(req, "magaza-kapat", magazaAdi + " (" + kisi.kullaniciAdi + "): " + neden);
    if (kisi.eposta) {
      eposta.gonder(kisi.eposta, "Mağazan kapatıldı",
        "Merhaba " + kisi.kullaniciAdi + ",\n\n\"" + magazaAdi + "\" mağazan yönetici tarafından kapatıldı:\n" + neden +
        "\n\nÜrünlerin yayından kaldırıldı. Tekrar mağaza başvurusu yapabilirsin.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: magazaAdi + " kapatıldı, " + kalkan + " ürün yayından kalktı." };
    res.redirect("/admin/kullanicilar");
  } catch (hata) {
    next(hata);
  }
};

// ---------- İşlem kaydı ----------
// Son 200 kayıt, en yeni en üstte. ?islem=giris-hatali ile tek bir işleme göre süzülebilir.
exports.kayitlar = async (req, res, next) => {
  try {
    let islem = "";
    // Object.hasOwn: sadece listede gerçekten olan anahtarlar ("constructor" gibi gizli özellikler değil)
    if (Object.hasOwn(Kayit.ISLEMLER, yazi(req.query.islem))) islem = yazi(req.query.islem);
    const kosul = {};
    if (islem) kosul.islem = islem;
    const kayitlar = await Kayit.findAll({ where: kosul, include: Kullanici, order: [["id", "DESC"]], limit: 200 });
    // Son 24 saatteki hatalı giriş sayısı (panelde uyarı için)
    const birGunOnce = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const hataliGiris = await Kayit.count({ where: { islem: ["giris-hatali", "giris-kilit"], createdAt: { [Op.gt]: birGunOnce } } });
    res.render("admin/kayitlar", { kayitlar, islem, ISLEMLER: Kayit.ISLEMLER, hataliGiris });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Deneme posta kutusu ----------
// Ders projesi: e-postalar gerçekten gönderilmez (helpers/eposta.js). Gönderilenler burada görünür.
exports.epostalar = (req, res) => {
  res.render("admin/eposta", { epostalar: eposta.gidenKutusu });
};
