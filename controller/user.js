// ============================================================
//  controller/user.js - Herkesin (misafirlerin de) görebildiği sayfalar
//  Not: Sadece onaylı (onayli: true) ürünler gösterilir.
// ============================================================
const { Op, Sequelize } = require("sequelize");
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Yorum = require("../models/yorum");
const Siparis = require("../models/siparis");
const Duyuru = require("../models/duyuru");
const Soru = require("../models/soru");
const Galeri = require("../models/galeri");
const { onlineSayisi, buradayim } = require("../helpers/canli");
const { yazi, tamSayi, aramaMetni } = require("../helpers/girdi");
const { haritaGruplari, xmlTarih } = require("../helpers/harita");

// Adresteki slug sadece küçük harf, rakam ve "-" olabilir (slugify böyle üretiyor).
// Başka bir şey gelirse (ör. %00 gibi garip karakterler) veritabanına hiç sormadan 404.
function slugMu(slug) {
  return /^[a-z0-9-]{1,150}$/.test(slug);
}

// Ürün listelerinde sıralama seçenekleri (?sirala=...)
const SIRALAMALAR = {
  yeni:   { ad: "En yeni",        sira: [["createdAt", "DESC"]] },
  ucuz:   { ad: "Fiyat (artan)",  sira: [["fiyat", "ASC"]] },
  pahali: { ad: "Fiyat (azalan)", sira: [["fiyat", "DESC"]] },
  puan:   { ad: "En beğenilen",   sira: [["ortPuan", "DESC"], ["yorumSayisi", "DESC"]] },
};

// ---------- Ana sayfa (+ arama) ----------
exports.anaSayfa = async (req, res, next) => {
  try {
    // Arama kutusundan geldiyse (?q=kazak) arama sonuçlarını göster
    const q = yazi(req.query.q).slice(0, 100);
    if (q != "") {
      // SQLite'ın LIKE'ı Türkçe harflerde büyük/küçük farkı gözetir ("çorap" yazınca "Çorap" çıkmaz).
      // Bu yüzden karşılaştırmayı JavaScript'te aramaMetni() ile yapıyoruz (helpers/girdi.js).
      const aranan = aramaMetni(q);
      const geciyor = (...metinler) => metinler.some((m) => aramaMetni(m).includes(aranan));
      const hepsi = await Urun.findAll({
        where: { onayli: true },
        include: Kullanici,
        order: [["baslik", "ASC"]],
      });
      // Ürün adında, açıklamasında ya da iplik türünde geçenler
      const urunler = hepsi.filter((u) => geciyor(u.baslik, u.aciklama, u.iplik));
      // Mağaza adında ya da kullanıcı adında geçenler (mağazası olmayan üyeler çıkmaz)
      const saticilar = await Kullanici.findAll({ where: { magazaAdi: { [Op.ne]: null } } });
      const magazalar = saticilar.filter((k) => geciyor(k.magazaAdi, k.kullaniciAdi)).slice(0, 8);
      return res.render("arama", { q: q, urunler: urunler, magazalar: magazalar });
    }

    // Kategoriler ve her birinde kaç ürün olduğu
    const kategoriler = await Kategori.findAll({ order: [["id", "ASC"]] });
    for (const kategori of kategoriler) {
      kategori.urunSayisi = await Urun.count({ where: { kategoriId: kategori.id, onayli: true } });
    }

    const yeniUrunler = await Urun.findAll({ where: { onayli: true }, include: Kullanici, order: [["createdAt", "DESC"]], limit: 8 });
    const sevilenler = await Urun.findAll({
      where: { onayli: true, yorumSayisi: { [Op.gt]: 0 } },
      include: Kullanici,
      order: [["ortPuan", "DESC"], ["yorumSayisi", "DESC"]],
      limit: 4,
    });
    const sonYorumlar = await Yorum.findAll({ include: [Kullanici, { model: Urun, where: { onayli: true } }], order: [["updatedAt", "DESC"]], limit: 3 });
    const sonDuyuru = await Duyuru.findOne({ order: [["tarih", "DESC"]] });

    res.render("index", {
      kategoriler: kategoriler,
      yeniUrunler: yeniUrunler,
      sevilenler: sevilenler,
      sonYorumlar: sonYorumlar,
      sonDuyuru: sonDuyuru,
    });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Ürün listesi: bütün ürünler ya da bir kategori ----------
exports.urunler = async (req, res, next) => {
  try {
    const kosul = { onayli: true };

    // Kategori sayfasıysa (/kategori/bere-ve-sapka)
    let kategori = null;
    if (req.params.slug) {
      if (!slugMu(req.params.slug)) return next();
      kategori = await Kategori.findOne({ where: { slug: req.params.slug } });
      if (!kategori) return next();   // böyle kategori yok -> 404
      kosul.kategoriId = kategori.id;
    }

    // Fiyat aralığı (?min=100&max=500)
    const min = tamSayi(req.query.min);
    const max = tamSayi(req.query.max);
    if (min > 0 && max > 0) {
      kosul.fiyat = { [Op.between]: [min, max] };
    } else if (min > 0) {
      kosul.fiyat = { [Op.gte]: min };   // büyük eşit
    } else if (max > 0) {
      kosul.fiyat = { [Op.lte]: max };   // küçük eşit
    }

    // İplik türü (?iplik=Alpaka). Sadece listedeki değerler kabul edilir.
    let iplik = "";
    if (Urun.IPLIKLER.includes(req.query.iplik)) {
      iplik = req.query.iplik;
      kosul.iplik = iplik;
    }

    // Sıralama (?sirala=ucuz)
    let sirala = "yeni";
    // Object.hasOwn: sadece listede gerçekten olan anahtarlar ("constructor" gibi gizli özellikler değil)
    if (Object.hasOwn(SIRALAMALAR, yazi(req.query.sirala))) sirala = yazi(req.query.sirala);

    // Sayfalama (?sayfa=2). Her sayfada 24 ürün.
    const SAYFA_BASI = 24;
    let sayfa = tamSayi(req.query.sayfa);
    if (!(sayfa > 0) || sayfa > 10000) sayfa = 1;   // çok büyük sayı SQL'de hataya yol açıyordu

    // findAndCountAll hem ürünleri (rows) hem toplam sayıyı (count) verir
    const sonuc = await Urun.findAndCountAll({
      where: kosul,
      include: Kullanici,
      order: SIRALAMALAR[sirala].sira,
      limit: SAYFA_BASI,
      offset: (sayfa - 1) * SAYFA_BASI,   // kaç ürün atlanacak
    });
    const sayfaSayisi = Math.ceil(sonuc.count / SAYFA_BASI);

    // Olmayan bir sayfa istendiyse (ör. ?sayfa=999) son sayfaya yönlendir; diğer seçimler adreste kalsın
    if (sayfa > 1 && sayfa > sayfaSayisi) {
      const adres = new URL(req.originalUrl, "http://site");
      adres.searchParams.set("sayfa", Math.max(sayfaSayisi, 1));
      return res.redirect(adres.pathname + adres.search);
    }

    res.render("urunler", {
      kategori: kategori,
      urunler: sonuc.rows,
      toplam: sonuc.count,
      sayfa: sayfa,
      sayfaSayisi: sayfaSayisi,
      sirala: sirala,
      SIRALAMALAR: SIRALAMALAR,
      min: min > 0 ? min : "",
      max: max > 0 ? max : "",
      iplik: iplik,
      IPLIKLER: Urun.IPLIKLER,
    });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Ürün sayfası ----------
exports.urun = async (req, res, next) => {
  try {
    if (!slugMu(req.params.slug)) return next();
    const urun = await Urun.findOne({ where: { slug: req.params.slug }, include: [Kullanici, Kategori] });
    if (!urun) return next();

    // Onaysız ürünü sadece satıcısı ve admin görebilir
    const ben = req.session.kullanici;
    if (!urun.onayli) {
      if (!ben) return next();
      if (ben.id != urun.kullaniciId && !ben.admin) return next();
    }

    await urun.increment("goruntulenme"); // görüntülenme sayısı +1
    const yorumlar = await Yorum.findAll({ where: { urunId: urun.id }, include: Kullanici, order: [["updatedAt", "DESC"]] });
    const saticininDigerleri = await Urun.findAll({
      where: { onayli: true, kullaniciId: urun.kullaniciId, id: { [Op.ne]: urun.id } },   // ne = eşit değil
      include: Kullanici,
      limit: 4,
    });
    // Benzer ürünler: aynı kategorideki diğer ürünlerden rastgele 8 tane.
    // Bu ürünün kendisi ve yukarıdaki "mağazasından" bölümünde çıkanlar tekrar gösterilmez.
    const gosterilenler = [urun.id];
    for (const u of saticininDigerleri) gosterilenler.push(u.id);
    const benzerler = await Urun.findAll({
      where: { onayli: true, kategoriId: urun.kategoriId, id: { [Op.notIn]: gosterilenler } },   // notIn = listede olmayan
      include: Kullanici,
      order: Sequelize.fn("RANDOM"),   // her açılışta farklı ürünler gelsin
      limit: 8,
    });
    const favoriSayisi = await urun.countFavorileyenler();

    // Giriş yapan üye bu ürünü teslim aldıysa yorum yazabilir
    let yorumYazabilir = false;
    let benimYorum = null;
    if (ben) {
      const teslimAldi = await Siparis.findOne({ where: { urunId: urun.id, aliciId: ben.id, durum: "teslim" } });
      if (teslimAldi) yorumYazabilir = true;
      for (const yorum of yorumlar) {
        if (yorum.kullaniciId == ben.id) benimYorum = yorum;
      }
    }

    res.render("urun", {
      urun: urun,
      yorumlar: yorumlar,
      saticininDigerleri: saticininDigerleri,
      benzerler: benzerler,
      favoriSayisi: favoriSayisi,
      yorumYazabilir: yorumYazabilir,
      benimYorum: benimYorum,
    });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Örgücüler (mağazalar) ----------
exports.magazalar = async (req, res, next) => {
  try {
    // En az bir onaylı ürünü olan üyeler mağaza sayılır (include + required: true -> INNER JOIN)
    const magazalar = await Kullanici.findAll({
      include: { model: Urun, where: { onayli: true }, required: true },
      order: [["kullaniciAdi", "ASC"]],
    });
    res.render("magazalar", { magazalar: magazalar });
  } catch (hata) {
    next(hata);
  }
};

exports.magaza = async (req, res, next) => {
  try {
    if (!/^[a-zA-Z0-9_]{1,50}$/.test(req.params.kullaniciAdi)) return next();
    const satici = await Kullanici.findOne({ where: { kullaniciAdi: req.params.kullaniciAdi } });
    if (!satici) return next();

    // Onay bekleyen ürünleri sadece mağaza sahibi görür
    let kendisiMi = false;
    if (req.session.isAuth && req.session.kullanici.id == satici.id) kendisiMi = true;
    const kosul = { kullaniciId: satici.id };
    if (!kendisiMi) kosul.onayli = true;
    const urunler = await Urun.findAll({ where: kosul, include: Kullanici, order: [["createdAt", "DESC"]] });

    // Mağazanın ürünlerine yazılmış yorumlar (Yorum -> Urun JOIN, ürünün satıcısı bu kişi)
    const yorumlar = await Yorum.findAll({
      include: [Kullanici, { model: Urun, where: { kullaniciId: satici.id } }],
      order: [["updatedAt", "DESC"]],
    });
    let toplamPuan = 0;
    for (const yorum of yorumlar) toplamPuan = toplamPuan + yorum.puan;
    let ortalama = 0;
    if (yorumlar.length > 0) ortalama = toplamPuan / yorumlar.length;

    const satisSayisi = await Siparis.count({ where: { saticiId: satici.id, durum: "teslim" } });

    res.render("magaza", {
      satici: satici,
      urunler: urunler,
      yorumlar: yorumlar,
      ortalama: ortalama,
      satisSayisi: satisSayisi,
      kendisiMi: kendisiMi,
    });
  } catch (hata) {
    next(hata);
  }
};

// ---------- Galeri, duyurular ----------
// /galeri -> bütün fotoğraflar, /galeri?album=İplikler -> sadece o albüm
exports.galeri = async (req, res, next) => {
  try {
    // Albüm sadece listedekilerden biri olabilir, değilse hepsi gösterilir
    let album = "";
    if (Galeri.ALBUMLER.includes(req.query.album)) album = req.query.album;

    const kosul = {};
    if (album) kosul.album = album;
    const resimler = await Galeri.findAll({
      where: kosul,
      include: Kullanici,              // fotoğraf bir örgücüye aitse mağaza adı da gelsin
      order: [["id", "DESC"]],         // en yeni en üstte
    });

    // Albüm düğmelerinde kaç fotoğraf olduğunu yazmak için
    const albumler = [];
    for (const ad of Galeri.ALBUMLER) {
      albumler.push({ ad: ad, sayi: await Galeri.count({ where: { album: ad } }) });
    }
    const toplam = await Galeri.count();

    res.render("galeri", { resimler: resimler, albumler: albumler, album: album, toplam: toplam });
  } catch (hata) {
    next(hata);
  }
};

exports.duyurular = async (req, res, next) => {
  try {
    const duyurular = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
    res.render("duyurular", { duyurular: duyurular });
  } catch (hata) {
    next(hata);
  }
};

exports.duyuru = async (req, res, next) => {
  try {
    if (!slugMu(req.params.slug)) return next();
    const duyuru = await Duyuru.findOne({ where: { slug: req.params.slug } });
    if (!duyuru) return next();
    res.render("duyuru", { duyuru: duyuru });
  } catch (hata) {
    next(hata);
  }
};

// ---------- S.S.S. ----------
exports.sss = async (req, res, next) => {
  try {
    const sorular = await Soru.findAll({ where: { yayinda: true }, order: [["id", "ASC"]] });
    res.render("sss", { sorular: sorular });
  } catch (hata) {
    next(hata);
  }
};

// Ziyaretçi soru gönderir -> admin cevaplayana kadar yayınlanmaz
exports.soruGonder = async (req, res, next) => {
  try {
    const soru = yazi(req.body.soru);
    // Aynı oturumdan 30 saniyede bir soru (art arda yüzlerce soru gönderilmesin)
    const bekle = req.session.sonSoru && Date.now() - req.session.sonSoru < 30 * 1000;
    if (soru.length < 5) {
      req.session.mesaj = { tur: "hata", metin: "Soru en az 5 karakter olmalı." };
    } else if (soru.length > 500) {
      req.session.mesaj = { tur: "hata", metin: "Soru en fazla 500 karakter olabilir (" + soru.length + " karakter yazdınız)." };
    } else if (bekle) {
      req.session.mesaj = { tur: "hata", metin: "Biraz önce soru gönderdiniz. Yeni soru için 30 saniye bekleyin." };
    } else {
      req.session.sonSoru = Date.now();
      await Soru.create({ soru: soru });
      req.session.mesaj = { tur: "basari", metin: "Sorunuz gönderildi. Cevaplanınca bu sayfada yayınlanacak." };
    }
    res.redirect("/sss");
  } catch (hata) {
    next(hata);
  }
};

// ---------- Site haritası ----------
// Site haritası sayfası (ziyaretçiler için): sitenin ağacı, alt dallar açılıp kapanır
exports.siteHaritasi = async (req, res, next) => {
  try {
    const kategoriler = await Kategori.findAll({
      include: { model: Urun, where: { onayli: true }, required: false },
      order: [["id", "ASC"], [Urun, "baslik", "ASC"]],
    });
    const magazalar = await Kullanici.findAll({
      include: { model: Urun, where: { onayli: true }, required: true },
      order: [["kullaniciAdi", "ASC"]],
    });
    const duyurular = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
    // Galeri: albümlere göre fotoğraflar (ağaçta Galeri > albüm > fotoğraflar)
    const albumler = [];
    for (const ad of Galeri.ALBUMLER) {
      albumler.push({ ad: ad, resimler: await Galeri.findAll({ where: { album: ad }, order: [["id", "DESC"]] }) });
    }
    res.render("site-haritasi", { kategoriler: kategoriler, magazalar: magazalar, duyurular: duyurular, albumler: albumler });
  } catch (hata) {
    next(hata);
  }
};

// XML'e yazılan metinde & < > " ' işaretleri kaçırılmalı (yoksa XML bozulur)
function xmlKacir(metin) {
  return String(metin).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

// /sitemap.xml: arama motorları için (sitemaps.org biçimi).
// Tarayıcıda açılınca düz kod gibi görünmesin diye XML'e public/js/sitemap.js bağlı: betik <url>'leri okuyup
// tablo olarak çizer (Chrome 156'dan beri XSL ile süsleme çalışmıyor). Arama motorları betiği çalıştırmaz.
exports.sitemapXml = async (req, res, next) => {
  try {
    const site = process.env.SITE_ADRESI || req.protocol + "://" + req.get("host");
    const gruplar = await haritaGruplari();

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml = xml + "<!-- İlmek site haritası (arama motorları için) -->\n";
    xml = xml + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
    // Sadece tarayıcı için: XML'i okunur bir sayfa olarak çizen betik (XHTML ad alanında olduğu için harita etiketi sayılmaz)
    xml = xml + '  <script xmlns="http://www.w3.org/1999/xhtml" src="/js/sitemap.js"></script>\n';
    for (const grup of gruplar) {
      xml = xml + "\n  <!-- " + grup.ad + " (" + grup.adresler.length + ") -->\n";
      for (const a of grup.adresler) {
        xml = xml + "  <url>\n";
        xml = xml + "    <loc>" + xmlKacir(site + a.yol) + "</loc>\n";
        if (a.tarih) xml = xml + "    <lastmod>" + xmlTarih(a.tarih) + "</lastmod>\n";
        xml = xml + "    <changefreq>" + a.siklik + "</changefreq>\n";
        xml = xml + "    <priority>" + a.oncelik + "</priority>\n";
        xml = xml + "  </url>\n";
      }
    }
    xml = xml + "</urlset>\n";
    res.type("application/xml").send(xml);
  } catch (hata) {
    next(hata);
  }
};

// ---------- Nabız: public/js/site.js 15 saniyede bir çağırır ----------
// Ziyaretçi sayfada durduğu sürece "çevrimiçi" sayılsın diye. Cevapta güncel online sayısı döner.
exports.nabiz = (req, res) => {
  buradayim(req);   // giriş yaptıysa hesabıyla, yoksa misafir olarak "şu an burada"
  res.json({ online: onlineSayisi() });
};
