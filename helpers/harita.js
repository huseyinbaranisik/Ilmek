// ============================================================
//  helpers/harita.js - Site haritasının adres listesi
//  Hem /sitemap.xml (arama motorları için) hem de /site-haritasi sayfasındaki
//  "XML haritası" sekmesi bu listeyi kullanır; ikisi hep aynı adresleri gösterir.
//
//  Her grup: { ad, ikon, adresler: [{ baslik, yol, tarih, siklik, oncelik }] }
//   - tarih:   son değişiklik (sitemap'te <lastmod>), bilinmiyorsa null
//   - siklik:  arama motoruna "ne sıklıkla değişir" ipucu (<changefreq>)
//   - oncelik: 0.0 - 1.0 arası, sitenin kendi içinde önem sırası (<priority>)
// ============================================================
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Duyuru = require("../models/duyuru");

async function haritaGruplari() {
  const sayfalar = [
    { baslik: "Ana sayfa",        yol: "/",                siklik: "daily",   oncelik: "1.0" },
    { baslik: "Tüm ürünler",      yol: "/urunler",         siklik: "daily",   oncelik: "0.9" },
    { baslik: "Mağazalar",        yol: "/magazalar",       siklik: "weekly",  oncelik: "0.7" },
    { baslik: "Galeri",           yol: "/galeri",          siklik: "weekly",  oncelik: "0.6" },
    { baslik: "Duyurular",        yol: "/duyurular",       siklik: "weekly",  oncelik: "0.6" },
    { baslik: "S.S.S.",           yol: "/sss",             siklik: "monthly", oncelik: "0.5" },
    { baslik: "Sipariş sorgula",  yol: "/siparis-sorgula", siklik: "yearly",  oncelik: "0.3" },
    { baslik: "Site haritası",    yol: "/site-haritasi",   siklik: "weekly",  oncelik: "0.3" },
  ].map((s) => ({ ...s, tarih: null }));

  const kategoriler = (await Kategori.findAll({ order: [["id", "ASC"]] })).map((k) => ({
    baslik: k.ad, yol: "/kategori/" + k.slug, tarih: null, siklik: "daily", oncelik: "0.8",
  }));

  // Ürünler kategorisiyle birlikte: sayfada kategori adını göstermek için
  const urunler = (await Urun.findAll({ where: { onayli: true }, include: Kategori, order: [["updatedAt", "DESC"]] })).map((u) => ({
    baslik: u.baslik, yol: "/urun/" + u.slug, tarih: u.updatedAt, siklik: "weekly", oncelik: "0.7",
    ek: u.kategori ? u.kategori.ad : "",
  }));

  // En az bir onaylı ürünü olan mağazalar (include + required: true -> INNER JOIN)
  const magazalar = (await Kullanici.findAll({
    include: { model: Urun, where: { onayli: true }, required: true }, order: [["kullaniciAdi", "ASC"]],
  })).map((m) => ({
    baslik: m.magazaAdi || m.kullaniciAdi, yol: "/magaza/" + m.kullaniciAdi, tarih: null, siklik: "weekly", oncelik: "0.6",
  }));

  const duyurular = (await Duyuru.findAll({ order: [["tarih", "DESC"]] })).map((d) => ({
    baslik: d.baslik, yol: "/duyuru/" + d.slug, tarih: d.tarih, siklik: "monthly", oncelik: "0.5",
  }));

  return [
    { ad: "Sayfalar",    ikon: "file-earmark-text", adresler: sayfalar },
    { ad: "Kategoriler", ikon: "tags",              adresler: kategoriler },
    { ad: "Ürünler",     ikon: "grid",              adresler: urunler },
    { ad: "Mağazalar",   ikon: "shop",              adresler: magazalar },
    { ad: "Duyurular",   ikon: "megaphone",         adresler: duyurular },
  ];
}

// 2026-12-11T09:30:00.000Z -> "2026-12-11" (sitemap'te tarih bu biçimde yazılır)
function xmlTarih(tarih) {
  return new Date(tarih).toISOString().slice(0, 10);
}

module.exports = { haritaGruplari, xmlTarih };
