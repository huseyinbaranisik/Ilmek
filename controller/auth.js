// ============================================================
//  controller/auth.js - Giriş, kayıt, çıkış, şifremi unuttum (dersteki controller/auth.js gibi)
//  Şifreler bcrypt ile hash'lenir: bcrypt.hash() kaydederken, bcrypt.compare() girişte.
// ============================================================
const bcrypt = require("bcrypt");
const crypto = require("crypto");          // Node'un kendi modülü: rastgele kod ve SHA-256
const Kullanici = require("../models/kullanici");
const Rol = require("../models/rol");
const { fn, col, where, Op } = require("sequelize");
const sinir = require("../helpers/giris-siniri");
const kaydet = require("../helpers/kayit");
const eposta = require("../helpers/eposta");

// Kullanıcı adını büyük/küçük harfe bakmadan arar: "Can", "CAN", "can" aynı kişi.
// (Telefon klavyeleri ilk harfi kendiliğinden büyük yazıyor.)
// SQL: WHERE lower(kullaniciAdi) = 'can'
function adlaBul(kullaniciAdi) {
  return Kullanici.findOne({
    where: where(fn("lower", col("kullaniciAdi")), kullaniciAdi.toLowerCase()),
    include: Rol,
  });
}

// Giriş başarılı olunca oturuma kullanıcı bilgisini yazar
function oturumAc(req, kullanici) {
  req.session.isAuth = 1;
  req.session.kullanici = {
    id: kullanici.id,
    ad: kullanici.kullaniciAdi,
    admin: kullanici.rol.ad === "Admin",
  };
}

// Sadece site içi adreslere geri dön (başka siteye yönlendirmeyi engeller)
function donusAdresi(req, varsayilan) {
  const url = req.query.url || "";
  return url.startsWith("/") && !url.startsWith("//") ? url : varsayilan;
}

exports.getGiris = (req, res) => {
  res.render("giris", { hata: null, url: req.query.url || "" });
};

exports.postGiris = async (req, res, next) => {
  try {
    // trim(): otomatik doldurmanın eklediği baştaki/sondaki boşlukları sil
    const ad = (req.body.kullaniciAdi || "").trim();
    const url = req.query.url || "";

    // 1) Bu ad kilitli mi? (5 yanlış denemeden sonra 10 dakika) Kilitliyse şifreye hiç bakılmaz.
    const kalan = sinir.kalanDakika(req, ad);
    if (kalan > 0) {
      return res.render("giris", { hata: "Çok fazla hatalı deneme. " + kalan + " dakika sonra tekrar deneyin.", url: url });
    }

    // 2) Kullanıcı yoksa ya da şifre uyuşmuyorsa: denemeyi say
    const kullanici = await adlaBul(ad);
    if (!kullanici || !(await bcrypt.compare(req.body.sifre || "", kullanici.sifre))) {
      const hak = sinir.hataliDeneme(req, ad);
      if (hak <= 0) {
        await kaydet(req, "giris-kilit", "Kullanıcı adı: " + ad, null);
        return res.render("giris", { hata: "Çok fazla hatalı deneme. 10 dakika sonra tekrar deneyin.", url: url });
      }
      await kaydet(req, "giris-hatali", "Kullanıcı adı: " + ad, null);
      let hata = "Kullanıcı adı veya şifre hatalı.";
      if (hak <= 2) hata = hata + " " + hak + " deneme hakkın kaldı.";
      return res.render("giris", { hata: hata, url: url });
    }

    // 3) Doğru: sayacı sıfırla, oturumu aç
    sinir.sayaciSifirla(req, ad);
    oturumAc(req, kullanici);
    await kaydet(req, "giris", kullanici.kullaniciAdi);
    res.redirect(donusAdresi(req, kullanici.rol.ad === "Admin" ? "/admin" : "/"));
  } catch (hata) {
    next(hata);
  }
};

exports.getKayit = (req, res) => {
  res.render("kayit", { hata: null });
};

exports.postKayit = async (req, res, next) => {
  try {
    const kullaniciAdi = (req.body.kullaniciAdi || "").trim();
    const sifre = req.body.sifre || "";
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(kullaniciAdi) || sifre.length < 6) {
      return res.render("kayit", { hata: "Kullanıcı adı 3-20 karakter (harf, rakam, _) ve şifre en az 6 karakter olmalı." });
    }
    // "Can" varken "can" adıyla ikinci bir hesap açılamasın
    if (await adlaBul(kullaniciAdi)) {
      return res.render("kayit", { hata: "Bu kullanıcı adı alınmış." });
    }
    const yeni = await Kullanici.create({
      kullaniciAdi,
      sifre: await bcrypt.hash(sifre, 10), // 10 = hash'leme turu (salt rounds)
      rolId: 2,                            // yeni kayıtlar "Üye" olur
    });
    oturumAc(req, await Kullanici.findByPk(yeni.id, { include: Rol }));
    req.session.mesaj = { tur: "basari", metin: "Hoş geldin " + kullaniciAdi + "! Artık sipariş verebilir, ürünleri favorilerine ekleyebilir ve kendi mağazanı açabilirsin." };
    res.redirect("/");
  } catch (hata) {
    next(hata);
  }
};

exports.cikis = async (req, res) => {
  delete req.session.isAuth;
  delete req.session.kullanici;
  res.redirect("/");
};

// ================= ŞİFREMİ UNUTTUM =================
// 1) Kullanıcı adını ya da e-postasını yazar.
// 2) Rastgele bir kod üretilir; e-postaya kodun kendisi, veritabanına kodun SHA-256 özeti yazılır.
// 3) Bağlantıya tıklayınca kod tekrar özetlenip veritabanındakiyle karşılaştırılır.
// 4) Yeni şifre kaydedilince kod silinir (tek kullanımlık). Kod 30 dakika geçerlidir.

const SIFIRLAMA_SURESI = 30 * 60 * 1000;   // 30 dakika

// Kodun SHA-256 özeti (64 karakterlik hex). Aynı kod hep aynı özeti verir, özetten kod bulunamaz.
function ozet(kod) {
  return crypto.createHash("sha256").update(kod).digest("hex");
}

// Bağlantıdaki koda ait, süresi dolmamış kullanıcı (yoksa null)
function kodlaBul(kod) {
  return Kullanici.findOne({
    where: { sifirlamaKodu: ozet(kod || ""), sifirlamaBitis: { [Op.gt]: new Date() } },   // gt = büyüktür
  });
}

exports.getSifremiUnuttum = (req, res) => {
  res.render("sifremi-unuttum", { gonderildi: false });
};

exports.postSifremiUnuttum = async (req, res, next) => {
  try {
    const yazilan = (req.body.kimlik || "").trim();
    // Kullanıcı adıyla ya da kayıtlı e-postayla bul
    let kullanici = null;
    if (yazilan) {
      kullanici = await adlaBul(yazilan);
      if (!kullanici) kullanici = await Kullanici.findOne({ where: where(fn("lower", col("eposta")), yazilan.toLowerCase()) });
    }

    if (kullanici) {
      const kod = crypto.randomBytes(32).toString("hex");   // tahmin edilemez 64 karakter
      await kullanici.update({ sifirlamaKodu: ozet(kod), sifirlamaBitis: new Date(Date.now() + SIFIRLAMA_SURESI) });
      const baglanti = req.protocol + "://" + req.get("host") + "/auth/sifre-yenile/" + kod;
      eposta.gonder(
        kullanici.eposta || kullanici.kullaniciAdi + " (kayıtlı e-postası yok)",
        "İlmek şifre sıfırlama",
        "Merhaba " + kullanici.kullaniciAdi + ",\nŞifreni yenilemek için bu bağlantıya tıkla (30 dakika geçerli):\n" + baglanti +
        "\nBu isteği sen yapmadıysan bu e-postayı yok sayabilirsin."
      );
      await kaydet(req, "sifre-istek", kullanici.kullaniciAdi, kullanici.id);
    }
    // Hesap olsun olmasın aynı cevap: böylece hangi kullanıcı adlarının var olduğu öğrenilemez
    res.render("sifremi-unuttum", { gonderildi: true });
  } catch (hata) {
    next(hata);
  }
};

exports.getSifreYenile = async (req, res, next) => {
  try {
    const kullanici = await kodlaBul(req.params.kod);
    res.render("sifre-yenile", { gecerli: !!kullanici, kod: req.params.kod, hata: null });
  } catch (hata) {
    next(hata);
  }
};

exports.postSifreYenile = async (req, res, next) => {
  try {
    const kullanici = await kodlaBul(req.params.kod);
    if (!kullanici) return res.render("sifre-yenile", { gecerli: false, kod: "", hata: null });

    const sifre = req.body.sifre || "";
    if (sifre.length < 6) {
      return res.render("sifre-yenile", { gecerli: true, kod: req.params.kod, hata: "Şifre en az 6 karakter olmalı." });
    }
    if (sifre !== req.body.sifre2) {
      return res.render("sifre-yenile", { gecerli: true, kod: req.params.kod, hata: "İki şifre aynı değil." });
    }

    // Yeni şifreyi kaydet ve kodu sil: aynı bağlantı ikinci kez kullanılamaz
    await kullanici.update({ sifre: await bcrypt.hash(sifre, 10), sifirlamaKodu: null, sifirlamaBitis: null });
    sinir.sayaciSifirla(req, kullanici.kullaniciAdi);   // kilitliyse kilidi de kaldır
    await kaydet(req, "sifre-yenilendi", kullanici.kullaniciAdi, kullanici.id);
    req.session.mesaj = { tur: "basari", metin: "Şifren yenilendi, yeni şifrenle giriş yapabilirsin." };
    res.redirect("/auth/giris");
  } catch (hata) {
    next(hata);
  }
};
