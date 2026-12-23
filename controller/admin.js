const Sequelize = require("sequelize");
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
const magaza = require("../helpers/magaza");
const slugfield = require("../helpers/slugfield");
const kaydet = require("../helpers/kayit");
const eposta = require("../helpers/eposta");
const dosya = require("../helpers/dosya");
const girdi = require("../helpers/girdi");
const db = require("../data/db");

const Op = Sequelize.Op;
const fn = Sequelize.fn;
const col = Sequelize.col;
const where = Sequelize.where;

async function toplamCiro() {
  const toplam = await Siparis.sum("toplam");
  if (!toplam) {
    return 0;
  }
  return toplam;
}

async function panel(req, res, next) {
  try {
    const sayilar = {
      urun: await Urun.count({ where: { onayli: true } }),
      bekleyen: await Urun.count({ where: { onayli: false } }),
      kullanici: await Kullanici.count(),
      siparis: await Siparis.count(),
      teslim: await Siparis.count({ where: { durum: "teslim" } }),
      ciro: await toplamCiro(),
      yorum: await Yorum.count(),
      cevapsiz: await Soru.count({ where: { cevap: null } }),
      favori: await db.models.favori.count(),
    };
    const durumlar = await Siparis.findAll({
      attributes: ["durum", [fn("COUNT", col("id")), "sayi"]],
      group: ["durum"],
      raw: true,
    });
    const populer = await Urun.findAll({ where: { onayli: true }, include: Kullanici, order: [["goruntulenme", "DESC"]], limit: 5 });
    res.render("admin/panel", { sayilar: sayilar, durumlar: durumlar, populer: populer });
  } catch (hata) {
    next(hata);
  }
}

async function urunler(req, res, next) {
  try {
    const bekleyenler = await Urun.findAll({ where: { onayli: false }, include: [Kullanici, Kategori], order: [["id", "ASC"]] });
    const yayindakiler = await Urun.findAll({ where: { onayli: true }, include: [Kullanici, Kategori], order: [["id", "DESC"]] });
    res.render("admin/urunler", { bekleyenler: bekleyenler, urunler: yayindakiler });
  } catch (hata) {
    next(hata);
  }
}

async function urunOnayla(req, res, next) {
  try {
    const urun = await Urun.findByPk(req.params.id, { include: { model: Kullanici, include: Rol } });
    if (!urun) {
      return res.redirect("/admin/urunler");
    }
    if (hesapTuru(urun.kullanici) === "uye") {
      req.session.mesaj = { tur: "hata", metin: "Satıcının mağazası kapalı; mağazası yeniden açılmadan ürünü yayınlanamaz." };
    } else {
      await urun.update({ onayli: true });
      await kaydet(req, "urun-onay", urun.baslik);
      req.session.mesaj = { tur: "basari", metin: "Ürün onaylandı ve yayınlandı." };
    }
    res.redirect("/admin/urunler");
  } catch (hata) {
    next(hata);
  }
}

async function urunSil(req, res, next) {
  try {
    const urun = await Urun.findByPk(req.params.id);
    if (!urun) {
      return res.redirect("/admin/urunler");
    }
    const siparisSayisi = await Siparis.count({ where: { urunId: urun.id } });
    if (siparisSayisi > 0) {
      await urun.update({ onayli: false });
      await kaydet(req, "urun-sil", urun.baslik + " (siparişi olduğu için satıştan kaldırıldı)");
      req.session.mesaj = { tur: "uyari", metin: "Bu ürünün siparişleri var; silinmedi, satıştan kaldırıldı. Siparişler korunuyor." };
    } else {
      await urun.destroy();
      dosya.dosyaSil(urun.resim);
      await kaydet(req, "urun-sil", urun.baslik);
      req.session.mesaj = { tur: "basari", metin: "Ürün silindi." };
    }
    res.redirect("/admin/urunler");
  } catch (hata) {
    next(hata);
  }
}

async function kategoriler(req, res, next) {
  try {
    const liste = await Kategori.findAll({ order: [["id", "ASC"]] });
    for (const kategori of liste) {
      kategori.urunSayisi = await Urun.count({ where: { kategoriId: kategori.id } });
    }
    res.render("admin/kategoriler", { kategoriler: liste });
  } catch (hata) {
    next(hata);
  }
}

function ikonAdi(deger) {
  const ikon = girdi.yazi(deger);
  if (ikon.length < 1 || ikon.length > 40) {
    return "bag-heart";
  }
  for (const harf of ikon) {
    const kucukHarf = harf >= "a" && harf <= "z";
    const rakam = harf >= "0" && harf <= "9";
    if (!kucukHarf && !rakam && harf !== "-") {
      return "bag-heart";
    }
  }
  return ikon;
}

async function kategoriVarMi(ad) {
  const aranan = ad.toLocaleLowerCase("tr");
  const hepsi = await Kategori.findAll();
  for (const kategori of hepsi) {
    if (kategori.ad.toLocaleLowerCase("tr") === aranan) {
      return true;
    }
  }
  return false;
}

async function kategoriEkle(req, res, next) {
  try {
    const ad = girdi.yazi(req.body.ad).slice(0, 50);
    const ikon = ikonAdi(req.body.ikon);
    if (!ad) {
      req.session.mesaj = { tur: "hata", metin: "Kategori adı boş olamaz." };
    } else if (await kategoriVarMi(ad)) {
      req.session.mesaj = { tur: "hata", metin: '"' + ad + '" adında bir kategori zaten var.' };
    } else {
      const slug = await slugfield.benzersizSlug(Kategori, ad);
      await Kategori.create({ ad: ad, ikon: ikon, slug: slug });
      await kaydet(req, "kategori-ekle", ad);
      req.session.mesaj = { tur: "basari", metin: '"' + ad + '" kategorisi eklendi: /kategori/' + slug };
    }
    res.redirect("/admin/kategoriler");
  } catch (hata) {
    next(hata);
  }
}

async function kategoriSil(req, res, next) {
  try {
    const kategori = await Kategori.findByPk(req.params.id);
    if (!kategori) {
      req.session.mesaj = { tur: "hata", metin: "Kategori bulunamadı." };
      return res.redirect("/admin/kategoriler");
    }
    const urunSayisi = await Urun.count({ where: { kategoriId: kategori.id } });
    if (urunSayisi > 0) {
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
}

async function siparisler(req, res, next) {
  try {
    const liste = await Siparis.findAll({
      include: [Urun, { model: Kullanici, as: "alici" }, { model: Kullanici, as: "satici" }],
      order: [["createdAt", "DESC"]],
    });
    res.render("admin/siparisler", { siparisler: liste });
  } catch (hata) {
    next(hata);
  }
}

async function duyurular(req, res, next) {
  try {
    const liste = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
    res.render("admin/duyurular", { duyurular: liste });
  } catch (hata) {
    next(hata);
  }
}

async function duyuruEkle(req, res, next) {
  try {
    const baslik = girdi.yazi(req.body.baslik);
    const icerik = girdi.yazi(req.body.icerik);
    if (!baslik || !icerik) {
      req.session.mesaj = { tur: "hata", metin: "Başlık ve içerik zorunlu." };
    } else if (baslik.length > 150 || icerik.length > 5000) {
      req.session.mesaj = { tur: "hata", metin: "Başlık en fazla 150, içerik en fazla 5000 karakter olabilir." };
    } else {
      const slug = await slugfield.benzersizSlug(Duyuru, baslik);
      await Duyuru.create({ baslik: baslik, icerik: icerik, slug: slug });
      await kaydet(req, "duyuru-ekle", baslik);
      req.session.mesaj = { tur: "basari", metin: "Duyuru yayınlandı." };
    }
    res.redirect("/admin/duyurular");
  } catch (hata) {
    next(hata);
  }
}

async function duyuruSil(req, res, next) {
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
}

async function sss(req, res, next) {
  try {
    const sorular = await Soru.findAll({ order: [["yayinda", "ASC"], ["id", "DESC"]] });
    res.render("admin/sss", { sorular: sorular });
  } catch (hata) {
    next(hata);
  }
}

async function soruCevapla(req, res, next) {
  try {
    const cevap = girdi.yazi(req.body.cevap).slice(0, 2000);
    const soru = await Soru.findByPk(req.params.id);
    if (!cevap) {
      req.session.mesaj = { tur: "hata", metin: "Cevap boş olamaz." };
    } else if (soru) {
      await soru.update({ cevap: cevap, yayinda: true });
      await kaydet(req, "soru-cevap", soru.soru);
      req.session.mesaj = { tur: "basari", metin: "Cevap yayınlandı." };
    }
    res.redirect("/admin/sss");
  } catch (hata) {
    next(hata);
  }
}

async function soruSil(req, res, next) {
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
}

async function galeri(req, res, next) {
  try {
    const resimler = await Galeri.findAll({ include: Kullanici, order: [["id", "DESC"]] });
    const orgucular = await Kullanici.findAll({ where: { magazaAdi: { [Op.ne]: null } }, order: [["magazaAdi", "ASC"]] });
    res.render("admin/galeri", { resimler: resimler, orgucular: orgucular, ALBUMLER: Galeri.ALBUMLER });
  } catch (hata) {
    next(hata);
  }
}

async function orgucuId(deger) {
  const id = girdi.yazi(deger);
  if (!id) {
    return null;
  }
  const orgucu = await Kullanici.findOne({ where: { id: id, magazaAdi: { [Op.ne]: null } } });
  if (!orgucu) {
    return null;
  }
  return orgucu.id;
}

async function galeriEkle(req, res, next) {
  try {
    const album = girdi.yazi(req.body.album);
    const kullaniciId = await orgucuId(req.body.kullaniciId);

    if (!req.file) {
      req.session.mesaj = { tur: "hata", metin: "Geçerli bir resim seçin (jpg, png, webp, gif)." };
    } else if (!Galeri.ALBUMLER.includes(album)) {
      dosya.yukleneniSil(req);
      req.session.mesaj = { tur: "hata", metin: "Bir albüm seçin." };
    } else {
      const aciklama = girdi.yazi(req.body.aciklama).slice(0, 100);
      await Galeri.create({
        resim: "/img/yuklenen/" + req.file.filename,
        aciklama: aciklama,
        album: album,
        kullaniciId: kullaniciId,
      });

      let kayitMetni = aciklama;
      if (!kayitMetni) {
        kayitMetni = req.file.originalname;
      }
      await kaydet(req, "galeri-ekle", album + ": " + kayitMetni);
      req.session.mesaj = { tur: "basari", metin: "Resim \"" + album + "\" albümüne eklendi." };
    }
    res.redirect("/admin/galeri");
  } catch (hata) {
    next(hata);
  }
}

async function galeriSil(req, res, next) {
  try {
    const resim = await Galeri.findByPk(req.params.id);
    if (resim) {
      await resim.destroy();
      dosya.dosyaSil(resim.resim);

      let kayitMetni = resim.aciklama;
      if (!kayitMetni) {
        kayitMetni = resim.resim;
      }
      await kaydet(req, "galeri-sil", resim.album + ": " + kayitMetni);
      req.session.mesaj = { tur: "basari", metin: "Resim silindi." };
    }
    res.redirect("/admin/galeri");
  } catch (hata) {
    next(hata);
  }
}

async function basvurular(req, res, next) {
  try {
    const bekleyenler = await Basvuru.findAll({ where: { durum: "bekliyor" }, include: Kullanici, order: [["createdAt", "ASC"]] });
    const sonuclananlar = await Basvuru.findAll({
      where: { durum: { [Op.ne]: "bekliyor" } },
      include: Kullanici,
      order: [["updatedAt", "DESC"]],
      limit: 20,
    });
    res.render("admin/basvurular", { bekleyenler: bekleyenler, sonuclananlar: sonuclananlar, DURUMLAR: Basvuru.DURUMLAR });
  } catch (hata) {
    next(hata);
  }
}

function bekleyenBasvuru(id) {
  return Basvuru.findOne({ where: { id: id, durum: "bekliyor" }, include: Kullanici });
}

async function magazayiAc(basvuru) {
  const t = await db.transaction();
  try {
    await basvuru.kullanici.update(
      { magazaAdi: basvuru.magazaAdi, sehir: basvuru.sehir, hakkinda: basvuru.hakkinda },
      { transaction: t }
    );
    await basvuru.update({ durum: "onaylandi" }, { transaction: t });
    await t.commit();
  } catch (hata) {
    await t.rollback();
    throw hata;
  }
}

async function basvuruOnayla(req, res, next) {
  try {
    const basvuru = await bekleyenBasvuru(req.params.id);
    if (!basvuru || !basvuru.kullanici) {
      req.session.mesaj = { tur: "hata", metin: "Başvuru bulunamadı ya da zaten sonuçlandı." };
      return res.redirect("/admin/basvurular");
    }
    const alinmis = await magaza.magazaAdiAlinmis(basvuru.magazaAdi, basvuru.kullaniciId);
    if (alinmis) {
      req.session.mesaj = { tur: "hata", metin: "Bu mağaza adı bu arada başka bir üyeye verilmiş; başvuruyu nedenini yazıp reddedin." };
      return res.redirect("/admin/basvurular");
    }

    await magazayiAc(basvuru);

    const kisi = basvuru.kullanici;
    await kaydet(req, "magaza-onay", basvuru.magazaAdi + " (" + kisi.kullaniciAdi + ")");
    if (kisi.eposta) {
      eposta.gonder(kisi.eposta, "Mağazan açıldı",
        "Merhaba " + kisi.kullaniciAdi + ",\n\n\"" + basvuru.magazaAdi + "\" mağazan onaylandı. Artık ürün ekleyebilirsin.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: basvuru.magazaAdi + " mağazası açıldı." };
    res.redirect("/admin/basvurular");
  } catch (hata) {
    next(hata);
  }
}

async function basvuruReddet(req, res, next) {
  try {
    const basvuru = await bekleyenBasvuru(req.params.id);
    const cevap = girdi.yazi(req.body.cevap).slice(0, 300);
    if (!basvuru) {
      req.session.mesaj = { tur: "hata", metin: "Başvuru bulunamadı ya da zaten sonuçlandı." };
      return res.redirect("/admin/basvurular");
    }
    if (!cevap) {
      req.session.mesaj = { tur: "hata", metin: "Reddederken nedenini yazın; üye başvuru sayfasında görür." };
      return res.redirect("/admin/basvurular");
    }

    await basvuru.update({ durum: "reddedildi", cevap: cevap });

    const kisi = basvuru.kullanici;
    let ad = "?";
    if (kisi) {
      ad = kisi.kullaniciAdi;
    }
    await kaydet(req, "magaza-red", basvuru.magazaAdi + " (" + ad + "): " + cevap);
    if (kisi && kisi.eposta) {
      eposta.gonder(kisi.eposta, "Mağaza başvurun hakkında",
        "Merhaba " + ad + ",\n\n\"" + basvuru.magazaAdi + "\" başvurun şu nedenle onaylanmadı:\n" + cevap + "\n\nDüzeltip tekrar başvurabilirsin.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: "Başvuru reddedildi." };
    res.redirect("/admin/basvurular");
  } catch (hata) {
    next(hata);
  }
}

const TURLER = { uye: "Üye", satici: "Mağaza sahibi", admin: "Admin" };

function hesapTuru(kisi) {
  if (kisi.rol && kisi.rol.ad === "Admin") {
    return "admin";
  }
  if (kisi.magazaAdi) {
    return "satici";
  }
  return "uye";
}

async function kullaniciSayfasi(req, res, form, hata) {
  let tur = "";
  if (Object.hasOwn(TURLER, girdi.yazi(req.query.tur))) {
    tur = req.query.tur;
  }

  const hepsi = await Kullanici.findAll({ include: Rol, order: [["id", "ASC"]] });
  const sayilar = { uye: 0, satici: 0, admin: 0 };
  const kullanicilar = [];
  for (const kisi of hepsi) {
    kisi.tur = hesapTuru(kisi);
    sayilar[kisi.tur] = sayilar[kisi.tur] + 1;

    if (tur && kisi.tur !== tur) {
      continue;
    }
    kisi.urunSayisi = await Urun.count({ where: { kullaniciId: kisi.id } });
    kisi.siparisSayisi = await Siparis.count({ where: { aliciId: kisi.id } });
    kullanicilar.push(kisi);
  }

  if (!form) {
    form = { tur: "uye" };
  }
  if (!hata) {
    hata = null;
  }
  let durumKodu = 200;
  if (hata) {
    durumKodu = 400;
  }

  res.status(durumKodu).render("admin/kullanicilar", {
    kullanicilar: kullanicilar,
    sayilar: sayilar,
    toplam: hepsi.length,
    tur: tur,
    TURLER: TURLER,
    form: form,
    hata: hata,
  });
}

async function kullanicilar(req, res, next) {
  try {
    await kullaniciSayfasi(req, res);
  } catch (hata) {
    next(hata);
  }
}

function kullaniciFormunuOku(req) {
  let tur = "uye";
  if (Object.hasOwn(TURLER, girdi.yazi(req.body.tur))) {
    tur = req.body.tur;
  }
  return {
    kullaniciAdi: girdi.yazi(req.body.kullaniciAdi),
    eposta: girdi.yazi(req.body.eposta).slice(0, 100),
    tur: tur,
    magazaAdi: girdi.yazi(req.body.magazaAdi).slice(0, 60),
    sehir: girdi.yazi(req.body.sehir).slice(0, 40),
  };
}

async function kullaniciHatasi(form, sifre) {
  if (!girdi.kullaniciAdiMi(form.kullaniciAdi, 3, 20)) {
    return "Kullanıcı adı 3-20 karakter olmalı (harf, rakam, _).";
  }
  if (sifre.trim().length < 6) {
    return "Şifre en az 6 karakter olmalı.";
  }
  if (form.eposta && !girdi.epostaMi(form.eposta)) {
    return "E-posta adresi geçersiz.";
  }
  if (form.tur === "satici" && form.magazaAdi.length < 3) {
    return "Mağaza sahibi için mağaza adı yazın (en az 3 karakter).";
  }

  const ayniAdli = await Kullanici.findOne({ where: where(fn("lower", col("kullaniciAdi")), form.kullaniciAdi.toLowerCase()) });
  if (ayniAdli) {
    return "Bu kullanıcı adı alınmış.";
  }

  if (form.tur === "satici") {
    const alinmis = await magaza.magazaAdiAlinmis(form.magazaAdi, 0);
    if (alinmis) {
      return "Bu mağaza adı başka bir üyede var.";
    }
  }
  return null;
}

async function kullaniciEkle(req, res, next) {
  try {
    const form = kullaniciFormunuOku(req);
    let sifre = "";
    if (typeof req.body.sifre === "string") {
      sifre = req.body.sifre;
    }

    const hata = await kullaniciHatasi(form, sifre);
    if (hata) {
      return kullaniciSayfasi(req, res, form, hata);
    }

    let rolId = 2;
    if (form.tur === "admin") {
      rolId = 1;
    }
    let magazaAdi = null;
    let sehir = null;
    if (form.tur === "satici") {
      magazaAdi = form.magazaAdi;
      if (form.sehir) {
        sehir = form.sehir;
      }
    }
    let epostaAdresi = null;
    if (form.eposta) {
      epostaAdresi = form.eposta;
    }

    const hash = await bcrypt.hash(sifre, 10);
    await Kullanici.create({
      kullaniciAdi: form.kullaniciAdi,
      sifre: hash,
      eposta: epostaAdresi,
      rolId: rolId,
      magazaAdi: magazaAdi,
      sehir: sehir,
    });

    const turAdi = TURLER[form.tur];
    await kaydet(req, "kullanici-ekle", form.kullaniciAdi + " (" + turAdi + ")");
    if (form.eposta) {
      eposta.gonder(form.eposta, "İlmek hesabın açıldı",
        "Merhaba " + form.kullaniciAdi + ",\n\nYönetici senin için bir İlmek hesabı açtı (" + turAdi + ").\n" +
        "Şifreni yöneticiden al. Değiştirmek istersen giriş sayfasındaki \"Şifremi unuttum\" bağlantısını kullan.\n\nİlmek");
    }
    req.session.mesaj = { tur: "basari", metin: form.kullaniciAdi + " hesabı açıldı (" + turAdi + ")." };
    res.redirect("/admin/kullanicilar");
  } catch (hata) {
    next(hata);
  }
}

async function rolDegistir(req, res, next) {
  try {
    const kisi = await Kullanici.findByPk(req.params.id, { include: Rol });

    let yeniRol = 2;
    if (req.body.rol === "admin") {
      yeniRol = 1;
    }

    if (!kisi) {
      req.session.mesaj = { tur: "hata", metin: "Kullanıcı bulunamadı." };
    } else if (kisi.id === req.session.kullanici.id) {
      req.session.mesaj = { tur: "hata", metin: "Kendi yetkini değiştiremezsin; başka bir admin değiştirebilir." };
    } else if (kisi.rolId === yeniRol) {
      let simdiki = "üye";
      if (yeniRol === 1) {
        simdiki = "admin";
      }
      req.session.mesaj = { tur: "uyari", metin: kisi.kullaniciAdi + " zaten " + simdiki + "." };
    } else {
      await kisi.update({ rolId: yeniRol, oturumSurumu: kisi.oturumSurumu + 1 });
      let ne = "adminliği alındı";
      if (yeniRol === 1) {
        ne = "admin yapıldı";
      }
      await kaydet(req, "yetki-degis", kisi.kullaniciAdi + " " + ne);
      req.session.mesaj = { tur: "basari", metin: kisi.kullaniciAdi + " " + ne + ". Açık oturumu kapandı, tekrar girince yeni yetkisiyle girer." };
    }
    res.redirect("/admin/kullanicilar");
  } catch (hata) {
    next(hata);
  }
}

async function magazayiKapat(kisi) {
  const t = await db.transaction();
  try {
    const sonuc = await Urun.update({ onayli: false }, { where: { kullaniciId: kisi.id, onayli: true }, transaction: t });
    const kalkan = sonuc[0];
    await kisi.update({ magazaAdi: null }, { transaction: t });
    await t.commit();
    return kalkan;
  } catch (hata) {
    await t.rollback();
    throw hata;
  }
}

async function magazaKapat(req, res, next) {
  try {
    const kisi = await Kullanici.findByPk(req.params.id);
    const neden = girdi.yazi(req.body.neden).slice(0, 300);
    if (!kisi || !kisi.magazaAdi) {
      req.session.mesaj = { tur: "hata", metin: "Bu kullanıcının mağazası yok." };
      return res.redirect("/admin/kullanicilar");
    }
    if (!neden) {
      req.session.mesaj = { tur: "hata", metin: "Mağaza yetkisini alırken nedenini yazın; kişiye e-postayla gider." };
      return res.redirect("/admin/kullanicilar");
    }

    const magazaAdi = kisi.magazaAdi;
    const kalkan = await magazayiKapat(kisi);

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
}

async function kayitlar(req, res, next) {
  try {
    let islem = "";
    if (Object.hasOwn(Kayit.ISLEMLER, girdi.yazi(req.query.islem))) {
      islem = girdi.yazi(req.query.islem);
    }
    const kosul = {};
    if (islem) {
      kosul.islem = islem;
    }
    const liste = await Kayit.findAll({ where: kosul, include: Kullanici, order: [["id", "DESC"]], limit: 200 });

    const birGunOnce = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const hataliGiris = await Kayit.count({
      where: { islem: ["giris-hatali", "giris-kilit"], createdAt: { [Op.gt]: birGunOnce } },
    });
    res.render("admin/kayitlar", { kayitlar: liste, islem: islem, ISLEMLER: Kayit.ISLEMLER, hataliGiris: hataliGiris });
  } catch (hata) {
    next(hata);
  }
}

function epostalar(req, res) {
  res.render("admin/eposta", { epostalar: eposta.gidenKutusu });
}

module.exports = {
  panel: panel,
  urunler: urunler,
  urunOnayla: urunOnayla,
  urunSil: urunSil,
  kategoriler: kategoriler,
  kategoriEkle: kategoriEkle,
  kategoriSil: kategoriSil,
  siparisler: siparisler,
  duyurular: duyurular,
  duyuruEkle: duyuruEkle,
  duyuruSil: duyuruSil,
  sss: sss,
  soruCevapla: soruCevapla,
  soruSil: soruSil,
  galeri: galeri,
  galeriEkle: galeriEkle,
  galeriSil: galeriSil,
  basvurular: basvurular,
  basvuruOnayla: basvuruOnayla,
  basvuruReddet: basvuruReddet,
  kullanicilar: kullanicilar,
  kullaniciEkle: kullaniciEkle,
  rolDegistir: rolDegistir,
  magazaKapat: magazaKapat,
  kayitlar: kayitlar,
  epostalar: epostalar,
};
