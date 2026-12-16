// ============================================================
//  controller/auth.js - Giriş, kayıt, çıkış, şifremi unuttum (dersteki controller/auth.js gibi)
//  Şifreler bcrypt ile hash'lenir: bcrypt.hash() kaydederken, bcrypt.compare() girişte.
// ============================================================
const bcrypt = require("bcrypt");
const crypto = require("crypto");          // Node'un kendi modülü: rastgele kod ve SHA-256
const Sequelize = require("sequelize");
const Kullanici = require("../models/kullanici");
const Rol = require("../models/rol");
const canli = require("../helpers/canli");             // online sayısı
const sinir = require("../helpers/giris-siniri");      // yanlış şifre sınırı
const kaydet = require("../helpers/kayit");
const eposta = require("../helpers/eposta");
const girdi = require("../helpers/girdi");

const Op = Sequelize.Op;      // Op.gt = "büyüktür" (SQL'de >)
const fn = Sequelize.fn;      // SQL fonksiyonu çağırmak için: fn("lower", ...)
const col = Sequelize.col;    // sütun adı: col("kullaniciAdi")
const where = Sequelize.where;

// Sitenin adresi: e-postadaki bağlantılar bununla kurulur. İstekteki "Host" başlığına güvenilmez,
// çünkü saldırgan onu değiştirip bağlantıyı kendi sitesine yönlendirebilir.
let SITE_ADRESI = process.env.SITE_ADRESI;
if (!SITE_ADRESI) {
  let port = process.env.PORT;
  if (!port) {
    port = 3000;
  }
  SITE_ADRESI = "http://localhost:" + port;
}

// Kullanıcı yoksa da bcrypt.compare çalışsın diye sahte bir hash. Böylece "kullanıcı var mı?"
// cevap süresinden anlaşılamaz (var olan kullanıcıda karşılaştırma ~100 ms sürüyor).
const SAHTE_HASH = bcrypt.hashSync("boyle-bir-kullanici-yok", 10);

// ================= YARDIMCI FONKSİYONLAR =================

// Kullanıcı adını büyük/küçük harfe bakmadan arar: "Can", "CAN", "can" aynı kişi.
// (Telefon klavyeleri ilk harfi kendiliğinden büyük yazıyor.)
// SQL: WHERE lower(kullaniciAdi) = 'can'      include: Rol -> kullanıcının rolü de gelir
function adlaBul(kullaniciAdi) {
  return Kullanici.findOne({
    where: where(fn("lower", col("kullaniciAdi")), kullaniciAdi.toLowerCase()),
    include: Rol,
  });
}

// Şifre alanını okur. Şifre kırpılmaz (trim yok): boşlukla biten şifre de çalışmalı.
function sifreOku(deger) {
  if (typeof deger === "string") {
    return deger;
  }
  return "";
}

// Oturumu (session) yeni bir kimlikle baştan açar (session fixation'a karşı).
// Saldırgan girişten önce kurbana kendi çerezini verse bile girişten sonra o çerez işe yaramaz.
// Ziyaretçi sayacı ve misafirken verilen siparişler yeni oturuma taşınır.
// req.session.regenerate eski usul "callback" ile çalışır; await edebilmek için Promise'e sarıyoruz.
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

// Giriş başarılı olunca oturuma kullanıcı bilgisini yazar
async function oturumAc(req, kullanici) {
  canli.ayril(req);          // misafir halini online listesinden çıkar (yoksa aynı kişi 2 sayılır)
  await oturumuYenile(req);
  req.session.isAuth = 1;
  req.session.kullanici = {
    id: kullanici.id,
    ad: kullanici.kullaniciAdi,
    admin: kullanici.rol.ad === "Admin",
    surum: kullanici.oturumSurumu,   // şifre değişince eski oturumları kapatmak için (middleware/locals.js)
  };
  canli.buradayim(req);      // artık hesabıyla çevrimiçi
}

// Sadece site içi adreslere geri dön (başka siteye yönlendirmeyi engeller).
// "//kotusite.com" ve "/\kotusite.com" tarayıcıda başka siteye gider, ikisi de reddedilir.
function donusAdresi(req, varsayilan) {
  const url = girdi.yazi(req.query.url);
  if (url.startsWith("/") && !url.startsWith("//") && !url.includes("\\")) {
    return url;
  }
  return varsayilan;
}

// ================= GİRİŞ =================

function getGiris(req, res) {
  res.render("giris", { hata: null, url: girdi.yazi(req.query.url) });
}

// Yanlış şifre: denemeyi say, kalan hakka göre mesaj göster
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
    // yazi(): metin değilse boş, ayrıca otomatik doldurmanın eklediği baştaki/sondaki boşlukları siler
    const ad = girdi.yazi(req.body.kullaniciAdi);
    const url = girdi.yazi(req.query.url);

    // 1) Bu ad kilitli mi? Kilitliyse şifreye hiç bakılmaz, deneme yine de kayda geçer.
    const kalan = sinir.kalanDakika(req, ad);
    if (kalan > 0) {
      await kaydet(req, "giris-kilit", "Kilitliyken deneme, kullanıcı adı: " + ad, null);
      return res.render("giris", { hata: "Çok fazla hatalı deneme. " + kalan + " dakika sonra tekrar deneyin.", url: url });
    }

    // 2) Kullanıcı yoksa ya da şifre uyuşmuyorsa: denemeyi say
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

    // 3) Doğru: sayacı sıfırla, oturumu yeni kimlikle aç
    sinir.sayaciSifirla(req, ad);
    await oturumAc(req, kullanici);
    await kaydet(req, "giris", kullanici.kullaniciAdi);

    // Admin panelden, üye ana sayfadan başlar (?url= varsa oraya döner)
    let varsayilan = "/";
    if (kullanici.rol.ad === "Admin") {
      varsayilan = "/admin";
    }
    res.redirect(donusAdresi(req, varsayilan));
  } catch (hata) {
    next(hata);
  }
}

// ================= KAYIT =================

function getKayit(req, res) {
  res.render("kayit", { hata: null });
}

async function postKayit(req, res, next) {
  try {
    const kullaniciAdi = girdi.yazi(req.body.kullaniciAdi);
    const sifre = sifreOku(req.body.sifre);

    // Şifre en az 6 karakter ve sadece boşluktan oluşamaz
    if (!girdi.kullaniciAdiMi(kullaniciAdi, 3, 20) || sifre.trim().length < 6) {
      return res.render("kayit", { hata: "Kullanıcı adı 3-20 karakter (harf, rakam, _) ve şifre en az 6 karakter olmalı." });
    }

    // "Can" varken "can" adıyla ikinci bir hesap açılamasın
    const ayniAdli = await adlaBul(kullaniciAdi);
    if (ayniAdli) {
      return res.render("kayit", { hata: "Bu kullanıcı adı alınmış." });
    }

    const hash = await bcrypt.hash(sifre, 10);   // 10 = hash'leme turu (salt rounds)
    const yeni = await Kullanici.create({
      kullaniciAdi: kullaniciAdi,
      sifre: hash,
      rolId: 2,                                  // yeni kayıtlar "Üye" olur
    });

    // Rolüyle birlikte (include) tekrar oku: oturumAc rol adına bakıyor
    const rolluKullanici = await Kullanici.findByPk(yeni.id, { include: Rol });
    await oturumAc(req, rolluKullanici);

    req.session.mesaj = { tur: "basari", metin: "Hoş geldin " + kullaniciAdi + "! Artık sipariş verebilir, ürünleri favorilerine ekleyebilir ve kendi mağazanı açabilirsin." };
    res.redirect("/");
  } catch (hata) {
    next(hata);
  }
}

// ================= ÇIKIŞ =================

// Çıkış: oturumu tamamen sil (çerezdeki eski kimlik bir daha işe yaramaz)
function cikis(req, res, next) {
  canli.ayril(req);   // hesabını online listesinden çıkar; ana sayfa açılınca misafir olarak sayılır
  req.session.destroy(function (hata) {
    if (hata) {
      return next(hata);
    }
    res.redirect("/");
  });
}

// ================= ŞİFREMİ UNUTTUM =================
// 1) Kullanıcı adını ya da e-postasını yazar.
// 2) Rastgele bir kod üretilir; e-postaya kodun kendisi, veritabanına kodun SHA-256 özeti yazılır.
// 3) Bağlantıya tıklayınca kod tekrar özetlenip veritabanındakiyle karşılaştırılır.
// 4) Yeni şifre kaydedilince kod silinir (tek kullanımlık). Kod 30 dakika geçerlidir.

const SIFIRLAMA_SURESI = 30 * 60 * 1000;   // 30 dakika
const ISTEK_ARASI = 60 * 1000;             // aynı oturumdan en fazla dakikada bir istek

// Kodun SHA-256 özeti (64 karakterlik hex). Aynı kod hep aynı özeti verir, özetten kod bulunamaz.
function ozet(kod) {
  return crypto.createHash("sha256").update(kod).digest("hex");
}

// Bağlantıdaki koda ait, süresi dolmamış kullanıcı (yoksa null)
function kodlaBul(kod) {
  if (!kod) {
    kod = "";
  }
  return Kullanici.findOne({
    where: { sifirlamaKodu: ozet(kod), sifirlamaBitis: { [Op.gt]: new Date() } },   // gt = büyüktür
  });
}

function getSifremiUnuttum(req, res) {
  res.render("sifremi-unuttum", { gonderildi: false });
}

// Kullanıcı adıyla ya da kayıtlı e-postayla bul (büyük/küçük harf fark etmez)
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

// Sıfırlama kodunu üretir, kaydeder ve (sahte) e-postayı gönderir
async function sifirlamaKoduGonder(req, kullanici) {
  const kod = crypto.randomBytes(32).toString("hex");   // tahmin edilemez 64 karakter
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
    // Art arda istekle posta kutusunu doldurmayı engelle: dakikada bir. Cevap yine aynı.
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
    // Hesap olsun olmasın aynı cevap: böylece hangi kullanıcı adlarının var olduğu öğrenilemez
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

    // Yeni şifreyi kaydet, kodu sil (aynı bağlantı ikinci kez kullanılamaz) ve oturum sürümünü artır:
    // bu hesapla açık olan eski oturumlar (ör. şifreyi çalan kişininki) bir sonraki istekte kapanır.
    const hash = await bcrypt.hash(sifre, 10);
    await kullanici.update({
      sifre: hash,
      sifirlamaKodu: null,
      sifirlamaBitis: null,
      oturumSurumu: kullanici.oturumSurumu + 1,
    });
    sinir.sayaciSifirla(req, kullanici.kullaniciAdi);   // kilitliyse kilidi de kaldır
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
