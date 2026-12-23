const bcrypt = require("bcrypt");
const crypto = require("crypto");
const Sequelize = require("sequelize");
const Kullanici = require("../models/kullanici");
const Rol = require("../models/rol");
const canli = require("../helpers/canli");
const sinir = require("../helpers/giris-siniri");
const kaydet = require("../helpers/kayit");
const eposta = require("../helpers/eposta");
const girdi = require("../helpers/girdi");

const Op = Sequelize.Op;
const fn = Sequelize.fn;
const col = Sequelize.col;
const where = Sequelize.where;

let SITE_ADRESI = process.env.SITE_ADRESI;
if (!SITE_ADRESI) {
  let port = process.env.PORT;
  if (!port) {
    port = 3000;
  }
  SITE_ADRESI = "http://localhost:" + port;
}

const SAHTE_HASH = bcrypt.hashSync("boyle-bir-kullanici-yok", 10);

function adlaBul(kullaniciAdi) {
  return Kullanici.findOne({
    where: where(fn("lower", col("kullaniciAdi")), kullaniciAdi.toLowerCase()),
    include: Rol,
  });
}

function sifreOku(deger) {
  if (typeof deger === "string") {
    return deger;
  }
  return "";
}

function oturumuYenile(req) {
  const sayildi = req.session.sayildi;
  const siparisNolari = req.session.siparisNolari;

  return new Promise(function (tamam, hatali) {
    req.session.regenerate(function (hata) {
      if (hata) {
        return hatali(hata);
      }
      req.session.sayildi = sayildi;
      req.session.siparisNolari = siparisNolari;
      tamam();
    });
  });
}

async function oturumAc(req, kullanici) {
  canli.ayril(req);
  await oturumuYenile(req);
  req.session.isAuth = 1;
  req.session.kullanici = {
    id: kullanici.id,
    ad: kullanici.kullaniciAdi,
    admin: kullanici.rol.ad === "Admin",
    surum: kullanici.oturumSurumu,
  };
  canli.buradayim(req);
}

function donusAdresi(req, varsayilan) {
  const url = girdi.yazi(req.query.url);
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) {
    return url;
  }
  return varsayilan;
}

function getGiris(req, res) {
  res.render("giris", { hata: null, url: girdi.yazi(req.query.url) });
}

async function hataliGiris(req, res, ad, url) {
  const hak = sinir.hataliDeneme(req, ad);
  if (hak <= 0) {
    await kaydet(req, "giris-kilit", "Kullanıcı adı: " + ad, null);
    return res.render("giris", { hata: "Çok fazla hatalı deneme. 10 dakika sonra tekrar deneyin.", url: url });
  }

  await kaydet(req, "giris-hatali", "Kullanıcı adı: " + ad, null);
  let hata = "Kullanıcı adı veya şifre hatalı.";
  if (hak <= 2) {
    hata = hata + " " + hak + " deneme hakkın kaldı.";
  }
  return res.render("giris", { hata: hata, url: url });
}

async function postGiris(req, res, next) {
  try {
    const ad = girdi.yazi(req.body.kullaniciAdi);
    const url = girdi.yazi(req.query.url);

    const kalan = sinir.kalanDakika(req, ad);
    if (kalan > 0) {
      await kaydet(req, "giris-kilit", "Kilitliyken deneme, kullanıcı adı: " + ad, null);
      return res.render("giris", { hata: "Çok fazla hatalı deneme. " + kalan + " dakika sonra tekrar deneyin.", url: url });
    }

    const kullanici = await adlaBul(ad);
    const sifre = sifreOku(req.body.sifre);

    let kayitliHash = SAHTE_HASH;
    if (kullanici) {
      kayitliHash = kullanici.sifre;
    }
    const dogru = await bcrypt.compare(sifre, kayitliHash);

    if (!kullanici || !dogru) {
      return hataliGiris(req, res, ad, url);
    }

    sinir.sayaciSifirla(req, ad);
    await oturumAc(req, kullanici);
    await kaydet(req, "giris", kullanici.kullaniciAdi);

    let varsayilan = "/";
    if (kullanici.rol.ad === "Admin") {
      varsayilan = "/admin";
    }
    res.redirect(donusAdresi(req, varsayilan));
  } catch (hata) {
    next(hata);
  }
}

function getKayit(req, res) {
  res.render("kayit", { hata: null });
}

async function postKayit(req, res, next) {
  try {
    const kullaniciAdi = girdi.yazi(req.body.kullaniciAdi);
    const sifre = sifreOku(req.body.sifre);

    if (!girdi.kullaniciAdiMi(kullaniciAdi, 3, 20) || sifre.trim().length < 6) {
      return res.render("kayit", { hata: "Kullanıcı adı 3-20 karakter (harf, rakam, _) ve şifre en az 6 karakter olmalı." });
    }

    const ayniAdli = await adlaBul(kullaniciAdi);
    if (ayniAdli) {
      return res.render("kayit", { hata: "Bu kullanıcı adı alınmış." });
    }

    const hash = await bcrypt.hash(sifre, 10);
    const yeni = await Kullanici.create({
      kullaniciAdi: kullaniciAdi,
      sifre: hash,
      rolId: 2,
    });

    const rolluKullanici = await Kullanici.findByPk(yeni.id, { include: Rol });
    await oturumAc(req, rolluKullanici);

    req.session.mesaj = { tur: "basari", metin: "Hoş geldin " + kullaniciAdi + "! Artık sipariş verebilir, ürünleri favorilerine ekleyebilir ve kendi mağazanı açabilirsin." };
    res.redirect("/");
  } catch (hata) {
    next(hata);
  }
}

function cikis(req, res, next) {
  canli.ayril(req);
  req.session.destroy(function (hata) {
    if (hata) {
      return next(hata);
    }
    res.redirect("/");
  });
}

const SIFIRLAMA_SURESI = 30 * 60 * 1000;
const ISTEK_ARASI = 60 * 1000;

function ozet(kod) {
  return crypto.createHash("sha256").update(kod).digest("hex");
}

function kodlaBul(kod) {
  if (!kod) {
    kod = "";
  }
  return Kullanici.findOne({
    where: { sifirlamaKodu: ozet(kod), sifirlamaBitis: { [Op.gt]: new Date() } },
  });
}

function getSifremiUnuttum(req, res) {
  res.render("sifremi-unuttum", { gonderildi: false });
}

async function adlaYaDaEpostaylaBul(yazilan) {
  if (!yazilan) {
    return null;
  }
  const adla = await adlaBul(yazilan);
  if (adla) {
    return adla;
  }
  return Kullanici.findOne({ where: where(fn("lower", col("eposta")), yazilan.toLowerCase()) });
}

async function sifirlamaKoduGonder(req, kullanici) {
  const kod = crypto.randomBytes(32).toString("hex");
  const bitis = new Date(Date.now() + SIFIRLAMA_SURESI);
  await kullanici.update({ sifirlamaKodu: ozet(kod), sifirlamaBitis: bitis });

  const baglanti = SITE_ADRESI + "/auth/sifre-yenile/" + kod;

  let kime = kullanici.eposta;
  if (!kime) {
    kime = kullanici.kullaniciAdi + " (kayıtlı e-postası yok)";
  }
  const metin = "Merhaba " + kullanici.kullaniciAdi + ",\nŞifreni yenilemek için bu bağlantıya tıkla (30 dakika geçerli):\n" + baglanti +
    "\nBu isteği sen yapmadıysan bu e-postayı yok sayabilirsin.";
  eposta.gonder(kime, "İlmek şifre sıfırlama", metin);

  await kaydet(req, "sifre-istek", kullanici.kullaniciAdi, kullanici.id);
}

async function postSifremiUnuttum(req, res, next) {
  try {
    const sonIstek = req.session.sonSifreIstegi;
    if (sonIstek && Date.now() - sonIstek < ISTEK_ARASI) {
      return res.render("sifremi-unuttum", { gonderildi: true });
    }
    req.session.sonSifreIstegi = Date.now();

    const yazilan = girdi.yazi(req.body.kimlik);
    const kullanici = await adlaYaDaEpostaylaBul(yazilan);
    if (kullanici) {
      await sifirlamaKoduGonder(req, kullanici);
    }
    res.render("sifremi-unuttum", { gonderildi: true });
  } catch (hata) {
    next(hata);
  }
}

async function getSifreYenile(req, res, next) {
  try {
    const kullanici = await kodlaBul(req.params.kod);
    let gecerli = false;
    if (kullanici) {
      gecerli = true;
    }
    res.render("sifre-yenile", { gecerli: gecerli, kod: req.params.kod, hata: null });
  } catch (hata) {
    next(hata);
  }
}

async function postSifreYenile(req, res, next) {
  try {
    const kullanici = await kodlaBul(req.params.kod);
    if (!kullanici) {
      return res.render("sifre-yenile", { gecerli: false, kod: "", hata: null });
    }

    const sifre = sifreOku(req.body.sifre);
    if (sifre.trim().length < 6) {
      return res.render("sifre-yenile", { gecerli: true, kod: req.params.kod, hata: "Şifre en az 6 karakter olmalı." });
    }
    if (sifre !== req.body.sifre2) {
      return res.render("sifre-yenile", { gecerli: true, kod: req.params.kod, hata: "İki şifre aynı değil." });
    }

    const hash = await bcrypt.hash(sifre, 10);
    await kullanici.update({
      sifre: hash,
      sifirlamaKodu: null,
      sifirlamaBitis: null,
      oturumSurumu: kullanici.oturumSurumu + 1,
    });
    sinir.sayaciSifirla(req, kullanici.kullaniciAdi);
    await kaydet(req, "sifre-yenilendi", kullanici.kullaniciAdi, kullanici.id);
    req.session.mesaj = { tur: "basari", metin: "Şifren yenilendi, yeni şifrenle giriş yapabilirsin." };
    res.redirect("/auth/giris");
  } catch (hata) {
    next(hata);
  }
}

module.exports = {
  getGiris: getGiris,
  postGiris: postGiris,
  getKayit: getKayit,
  postKayit: postKayit,
  cikis: cikis,
  getSifremiUnuttum: getSifremiUnuttum,
  postSifremiUnuttum: postSifremiUnuttum,
  getSifreYenile: getSifreYenile,
  postSifreYenile: postSifreYenile,
};
