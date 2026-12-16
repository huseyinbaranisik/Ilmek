// ============================================================
//  middleware/locals.js - Her istekte çalışır
//  1) Ziyaretçi sayacı  2) Online işareti  3) Bütün sayfalarda kullanılan değişkenler
//  res.locals'a konan her değişken EJS sayfalarında doğrudan kullanılabilir.
// ============================================================
const crypto = require("crypto");
const Op = require("sequelize").Op;   // Op.ne = "eşit değil", Op.or = "veya"
const Sayac = require("../models/sayac");
const Ziyaret = require("../models/ziyaret");
const Kullanici = require("../models/kullanici");
const Kategori = require("../models/kategori");
const Siparis = require("../models/siparis");
const Mesaj = require("../models/mesaj");
const Basvuru = require("../models/basvuru");
const canli = require("../helpers/canli");

// IP adresi saklanmaz, gizli bir anahtarla karıştırılıp özeti (hash) alınır (geri çevrilemez)
const IZ_ANAHTARI = process.env.OTURUM_ANAHTARI || "ilmek-ziyaret-izi";

function ipIzi(req) {
  let ip = req.ip;
  if (!ip) {
    ip = "";
  }
  if (ip.startsWith("::ffff:")) {          // "::ffff:127.0.0.1" -> "127.0.0.1"
    ip = ip.slice("::ffff:".length);
  }
  return crypto.createHash("sha256").update(IZ_ANAHTARI + ip).digest("hex");
}

// Bugünün yerel tarihi: "2026-12-11"
function bugun() {
  const t = new Date();
  const yil = t.getFullYear();
  const ay = String(t.getMonth() + 1).padStart(2, "0");   // 3 -> "03" (getMonth 0'dan başlar)
  const gun = String(t.getDate()).padStart(2, "0");
  return yil + "-" + ay + "-" + gun;
}

// 1) Ziyaretçi sayacı: aynı IP adresi günde bir kez sayılır.
//    Oturum silinse (çıkış yapsa, çerezleri temizlese) bile aynı gün aynı adres tekrar sayılmaz.
//    req.session.sayildi sadece her istekte veritabanına sormamak için (bu oturumda zaten bakıldı).
//    Sadece sayfa açan GET istekleri sayılır (form gönderimi, /api/... istekleri değil).
async function ziyaretciSay(req) {
  if (req.session.sayildi) return;
  if (req.method !== "GET") return;
  if (req.path.startsWith("/api/")) return;

  try {
    // findOrCreate iki şey döndürür: [kayıt, yeniMiOlusturuldu]
    const sonuc = await Ziyaret.findOrCreate({ where: { iz: ipIzi(req), gun: bugun() } });
    const yeniOlusturuldu = sonuc[1];
    if (yeniOlusturuldu) {
      await Sayac.increment("deger", { where: { ad: "ziyaretci" } });
    }
  } catch (hata) {
    // Aynı anda iki istek gelirse ikincisi benzersizlik kuralına takılır: zaten sayılmış demek
    if (hata.name !== "SequelizeUniqueConstraintError") {
      throw hata;
    }
  }
  req.session.sayildi = true;
}

// Giriş yapmamış (misafir) biri için değerler. Giriş yapmışsa uyeBilgileri() bunları doldurur.
function varsayilanlar(res) {
  res.locals.kullanici = null;     // misafirse null kalır
  res.locals.favoriIdler = [];     // favorilediği ürünlerin id'leri (kalpleri dolu göstermek için)
  res.locals.yeniSiparis = 0;      // satıcının kargoya vermesi gereken sipariş sayısı (menüde rozet)
  res.locals.okunmamisMesaj = 0;   // bana gelen, henüz okumadığım mesaj sayısı (menüde rozet)
  res.locals.saticiyim = false;    // admin onaylı bir mağazam var mı (menüde "Ürün ekle" ya da "Mağaza aç")
  res.locals.satisVar = false;     // bana hiç sipariş gelmiş mi (mağazası kapansa da siparişlerini tamamlayabilsin)
  res.locals.bekleyenBasvuru = 0;  // admin için: onay bekleyen mağaza başvurusu sayısı
}

// Giriş yapmış üyenin menüde görünen bilgileri
async function uyeBilgileri(req, res) {
  const ben = await Kullanici.findByPk(req.session.kullanici.id);

  // Hesap silinmişse ya da şifre değiştiyse (oturum sürümü eskiyse) bu oturumu kapat.
  // Böylece şifresi çalınan kullanıcı şifresini yenileyince saldırganın oturumu da düşer.
  if (!ben || ben.oturumSurumu !== req.session.kullanici.surum) {
    delete req.session.isAuth;
    delete req.session.kullanici;
    return;   // artık misafir: varsayılan değerler kalır
  }

  res.locals.kullanici = req.session.kullanici;

  // Mağaza adı sadece admin onayıyla yazılır; adı varsa satıcıdır
  if (ben.magazaAdi) {
    res.locals.saticiyim = true;
  }

  if (req.session.kullanici.admin) {
    res.locals.bekleyenBasvuru = await Basvuru.count({ where: { durum: "bekliyor" } });
  }

  const favoriler = await ben.getFavoriler();   // ilişki (belongsToMany) fonksiyonu
  for (const urun of favoriler) {
    res.locals.favoriIdler.push(urun.id);
  }

  res.locals.yeniSiparis = await Siparis.count({ where: { saticiId: ben.id, durum: "hazirlaniyor" } });

  const satisSayisi = await Siparis.count({ where: { saticiId: ben.id } });
  if (satisSayisi > 0) {
    res.locals.satisVar = true;
  }

  // Okunmamış mesajlar: alıcısı ya da satıcısı olduğum siparişlerde, başkasının yazdığı, okunmamış
  res.locals.okunmamisMesaj = await Mesaj.count({
    where: { okundu: false, gonderenId: { [Op.ne]: ben.id } },
    include: { model: Siparis, where: { [Op.or]: [{ aliciId: ben.id }, { saticiId: ben.id }] } },
  });
}

// EJS'te kullanılan küçük yardımcı fonksiyonlar
function tarihYaz(tarih) {          // "26 Kasım 2026"
  return new Date(tarih).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

function saatYaz(tarih) {           // "27 Kasım 2026 14:05"
  return new Date(tarih).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function tl(sayi) {                 // 1250 -> "1.250 ₺"
  return sayi.toLocaleString("tr-TR") + " ₺";
}

function yildiz(puan) {             // 4 -> "★★★★☆"
  const dolu = Math.round(puan);
  return "★".repeat(dolu) + "☆".repeat(5 - dolu);
}

async function locals(req, res, next) {
  try {
    await ziyaretciSay(req);
    const sayac = await Sayac.findByPk("ziyaretci");

    // 2) Online sayısı: işaretleme burada değil, sayfadaki nabız isteğinde (controller/user.js -> nabiz).
    //    Böylece sadece sayfası açık gerçek tarayıcılar sayılır (helpers/canli.js).

    // 3) Bütün EJS sayfalarında kullanılabilecek değişkenler
    varsayilanlar(res);
    if (req.session.isAuth) {
      await uyeBilgileri(req, res);
    }

    res.locals.menuKategoriler = await Kategori.findAll({ order: [["id", "ASC"]] }); // üst menü

    if (sayac) {
      res.locals.ziyaretci = sayac.deger;
    } else {
      res.locals.ziyaretci = 0;
    }
    res.locals.online = canli.onlineSayisi();
    res.locals.yol = req.path;   // menüde bulunduğumuz sayfayı işaretlemek için
    res.locals.DURUMLAR = Siparis.DURUMLAR;

    res.locals.tarihYaz = tarihYaz;
    res.locals.saatYaz = saatYaz;
    res.locals.tl = tl;
    res.locals.yildiz = yildiz;

    // Tek seferlik bilgi mesajı (dersteki req.session.message gibi): bir kez gösterilip silinir
    if (req.session.mesaj) {
      res.locals.mesaj = req.session.mesaj;
    } else {
      res.locals.mesaj = null;
    }
    delete req.session.mesaj;

    next();
  } catch (hata) {
    next(hata);
  }
}

module.exports = locals;
