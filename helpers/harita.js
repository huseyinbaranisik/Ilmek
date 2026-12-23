const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Duyuru = require("../models/duyuru");

function sabitSayfalar() {
  return [
    { baslik: "Ana sayfa",        yol: "/",                siklik: "daily",   oncelik: "1.0", tarih: null },
    { baslik: "Tüm ürünler",      yol: "/urunler",         siklik: "daily",   oncelik: "0.9", tarih: null },
    { baslik: "Mağazalar",        yol: "/magazalar",       siklik: "weekly",  oncelik: "0.7", tarih: null },
    { baslik: "Galeri",           yol: "/galeri",          siklik: "weekly",  oncelik: "0.6", tarih: null },
    { baslik: "Duyurular",        yol: "/duyurular",       siklik: "weekly",  oncelik: "0.6", tarih: null },
    { baslik: "S.S.S.",           yol: "/sss",             siklik: "monthly", oncelik: "0.5", tarih: null },
    { baslik: "Sipariş sorgula",  yol: "/siparis-sorgula", siklik: "yearly",  oncelik: "0.3", tarih: null },
    { baslik: "Site haritası",    yol: "/site-haritasi",   siklik: "weekly",  oncelik: "0.3", tarih: null },
  ];
}

async function kategoriAdresleri() {
  const kategoriler = await Kategori.findAll({ order: [["id", "ASC"]] });
  const adresler = [];
  for (const k of kategoriler) {
    adresler.push({ baslik: k.ad, yol: "/kategori/" + k.slug, tarih: null, siklik: "daily", oncelik: "0.8" });
  }
  return adresler;
}

async function urunAdresleri() {
  const urunler = await Urun.findAll({ where: { onayli: true }, include: Kategori, order: [["updatedAt", "DESC"]] });
  const adresler = [];
  for (const u of urunler) {
    let kategoriAdi = "";
    if (u.kategori) {
      kategoriAdi = u.kategori.ad;
    }
    adresler.push({ baslik: u.baslik, yol: "/urun/" + u.slug, tarih: u.updatedAt, siklik: "weekly", oncelik: "0.7", ek: kategoriAdi });
  }
  return adresler;
}

async function magazaAdresleri() {
  const magazalar = await Kullanici.findAll({
    include: { model: Urun, where: { onayli: true }, required: true },
    order: [["kullaniciAdi", "ASC"]],
  });
  const adresler = [];
  for (const m of magazalar) {
    let baslik = m.magazaAdi;
    if (!baslik) {
      baslik = m.kullaniciAdi;
    }
    adresler.push({ baslik: baslik, yol: "/magaza/" + m.kullaniciAdi, tarih: null, siklik: "weekly", oncelik: "0.6" });
  }
  return adresler;
}

async function duyuruAdresleri() {
  const duyurular = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
  const adresler = [];
  for (const d of duyurular) {
    adresler.push({ baslik: d.baslik, yol: "/duyuru/" + d.slug, tarih: d.tarih, siklik: "monthly", oncelik: "0.5" });
  }
  return adresler;
}

async function haritaGruplari() {
  const sayfalar = sabitSayfalar();
  const kategoriler = await kategoriAdresleri();
  const urunler = await urunAdresleri();
  const magazalar = await magazaAdresleri();
  const duyurular = await duyuruAdresleri();

  return [
    { ad: "Sayfalar",    ikon: "file-earmark-text", adresler: sayfalar },
    { ad: "Kategoriler", ikon: "tags",              adresler: kategoriler },
    { ad: "Ürünler",     ikon: "grid",              adresler: urunler },
    { ad: "Mağazalar",   ikon: "shop",              adresler: magazalar },
    { ad: "Duyurular",   ikon: "megaphone",         adresler: duyurular },
  ];
}

function xmlTarih(tarih) {
  const tamTarih = new Date(tarih).toISOString();
  return tamTarih.slice(0, 10);
}

module.exports = {
  haritaGruplari: haritaGruplari,
  xmlTarih: xmlTarih,
};
