// ============================================================
//  middleware/locals.js - Her istekte çalışır
//  1) Ziyaretçi sayacı  2) Online işareti  3) Bütün sayfalarda kullanılan değişkenler
// ============================================================
const crypto = require("crypto");
const Sayac = require("../models/sayac");
const Ziyaret = require("../models/ziyaret");
const Kullanici = require("../models/kullanici");
const Kategori = require("../models/kategori");
const Siparis = require("../models/siparis");
const Mesaj = require("../models/mesaj");
const Basvuru = require("../models/basvuru");
const { Op } = require("sequelize");
const { onlineSayisi } = require("../helpers/canli");

// IP adresi saklanmaz, gizli bir anahtarla karıştırılıp özeti alınır (geri çevrilemez)
const IZ_ANAHTARI = process.env.OTURUM_ANAHTARI || "ilmek-ziyaret-izi";
function ipIzi(req) {
  const ip = (req.ip || "").replace(/^::ffff:/, "");   // "::ffff:127.0.0.1" -> "127.0.0.1"
  return crypto.createHash("sha256").update(IZ_ANAHTARI + ip).digest("hex");
}
function bugun() {                                      // yerel tarih: "2026-12-11"
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}

module.exports = async (req, res, next) => {
  try {
    // 1) Ziyaretçi sayacı: aynı IP adresi günde bir kez sayılır.
    //    Oturum silinse (çıkış yapsa, çerezleri temizlese) bile aynı gün aynı adres tekrar sayılmaz.
    //    req.session.sayildi sadece her istekte veritabanına sormamak için (bu oturumda zaten bakıldı).
    //    Sadece sayfa açan GET istekleri sayılır (form gönderimi, /api/... istekleri değil).
    if (!req.session.sayildi && req.method === "GET" && !req.path.startsWith("/api/")) {
      try {
        const [, yeni] = await Ziyaret.findOrCreate({ where: { iz: ipIzi(req), gun: bugun() } });
        if (yeni) await Sayac.increment("deger", { where: { ad: "ziyaretci" } });
      } catch (hata) {
        // Aynı anda iki istek gelirse ikincisi benzersizlik kuralına takılır: zaten sayılmış demek
        if (hata.name !== "SequelizeUniqueConstraintError") throw hata;
      }
      req.session.sayildi = true;
    }
    const sayac = await Sayac.findByPk("ziyaretci");

    // 2) Online sayısı: işaretleme burada değil, sayfadaki nabız isteğinde (controller/user.js -> nabiz).
    //    Böylece sadece sayfası açık gerçek tarayıcılar sayılır (helpers/canli.js).

    // 3) Bütün EJS sayfalarında kullanılabilecek değişkenler
    res.locals.kullanici = null;     // misafirse null kalır
    res.locals.favoriIdler = [];     // favorilediği ürünlerin id'leri (kalpleri dolu göstermek için)
    res.locals.yeniSiparis = 0;      // satıcının kargoya vermesi gereken sipariş sayısı (menüde rozet)
    res.locals.okunmamisMesaj = 0;   // bana gelen, henüz okumadığım mesaj sayısı (menüde rozet)
    res.locals.saticiyim = false;    // admin onaylı bir mağazam var mı (menüde "Ürün ekle" ya da "Mağaza aç")
    res.locals.satisVar = false;     // bana hiç sipariş gelmiş mi (mağazası kapansa da siparişlerini tamamlayabilsin)
    res.locals.bekleyenBasvuru = 0;  // admin için: onay bekleyen mağaza başvurusu sayısı

    if (req.session.isAuth) {
      const ben = await Kullanici.findByPk(req.session.kullanici.id);
      // Hesap silinmişse ya da şifre değiştiyse (oturum sürümü eskiyse) bu oturumu kapat.
      // Böylece şifresi çalınan kullanıcı şifresini yenileyince saldırganın oturumu da düşer.
      if (!ben || ben.oturumSurumu !== req.session.kullanici.surum) {
        delete req.session.isAuth;
        delete req.session.kullanici;
      }
      res.locals.kullanici = req.session.kullanici || null;
      if (ben && req.session.isAuth) {
        res.locals.saticiyim = !!ben.magazaAdi;   // mağaza adı sadece admin onayıyla yazılır
        if (req.session.kullanici.admin) res.locals.bekleyenBasvuru = await Basvuru.count({ where: { durum: "bekliyor" } });
        const favoriler = await ben.getFavoriler();
        for (const urun of favoriler) res.locals.favoriIdler.push(urun.id);
        res.locals.yeniSiparis = await Siparis.count({ where: { saticiId: ben.id, durum: "hazirlaniyor" } });
        res.locals.satisVar = (await Siparis.count({ where: { saticiId: ben.id } })) > 0;
        // Okunmamış mesajlar: alıcısı ya da satıcısı olduğum siparişlerde, başkasının yazdığı, okunmamış
        res.locals.okunmamisMesaj = await Mesaj.count({
          where: { okundu: false, gonderenId: { [Op.ne]: ben.id } },
          include: { model: Siparis, where: { [Op.or]: [{ aliciId: ben.id }, { saticiId: ben.id }] } },
        });
      }
    }

    res.locals.menuKategoriler = await Kategori.findAll({ order: [["id", "ASC"]] }); // üst menü
    res.locals.ziyaretci = sayac ? sayac.deger : 0;
    res.locals.online = onlineSayisi();
    res.locals.yol = req.path;   // menüde bulunduğumuz sayfayı işaretlemek için
    res.locals.DURUMLAR = Siparis.DURUMLAR;

    // EJS'te kullanılan küçük yardımcı fonksiyonlar
    res.locals.tarihYaz = function (tarih) {          // "26 Kasım 2026"
      return new Date(tarih).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
    };
    res.locals.saatYaz = function (tarih) {           // "27 Kasım 2026 14:05"
      return new Date(tarih).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
    };
    res.locals.tl = function (sayi) {                 // 1250 -> "1.250 ₺"
      return sayi.toLocaleString("tr-TR") + " ₺";
    };
    res.locals.yildiz = function (puan) {             // 4 -> "★★★★☆"
      const dolu = Math.round(puan);
      return "★".repeat(dolu) + "☆".repeat(5 - dolu);
    };

    // Tek seferlik bilgi mesajı (dersteki req.session.message gibi)
    res.locals.mesaj = req.session.mesaj || null;
    delete req.session.mesaj;
    next();
  } catch (hata) {
    next(hata);
  }
};
