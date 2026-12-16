// ============================================================
//  controller/user.js - Herkesin (misafirlerin de) görebildiği sayfalar
//  Not: Sadece onaylı (onayli: true) ürünler gösterilir.
// ============================================================
const Sequelize = require("sequelize");
const Urun = require("../models/urun");
const Kategori = require("../models/kategori");
const Kullanici = require("../models/kullanici");
const Yorum = require("../models/yorum");
const Siparis = require("../models/siparis");
const Duyuru = require("../models/duyuru");
const Soru = require("../models/soru");
const Galeri = require("../models/galeri");
const canli = require("../helpers/canli");
const girdi = require("../helpers/girdi");
const harita = require("../helpers/harita");

const Op = Sequelize.Op;   // Op.ne = eşit değil, Op.gt = büyüktür, Op.between = arasında ...

// ================= ADRES KONTROLLERİ =================

// Adresteki slug sadece küçük harf, rakam ve "-" olabilir (slugify böyle üretiyor), en fazla 150 karakter.
// Başka bir şey gelirse (ör. %00 gibi garip karakterler) veritabanına hiç sormadan 404.
function slugMu(slug) {
  if (slug.length < 1 || slug.length > 150) {
    return false;
  }
  for (const harf of slug) {
    const kucukHarf = harf >= "a" && harf <= "z";
    const rakam = harf >= "0" && harf <= "9";
    if (!kucukHarf && !rakam && harf !== "-") {
      return false;
    }
  }
  return true;
}

// Ürün listelerinde sıralama seçenekleri (?sirala=...)
const SIRALAMALAR = {
  yeni:   { ad: "En yeni",        sira: [["createdAt", "DESC"]] },
  ucuz:   { ad: "Fiyat (artan)",  sira: [["fiyat", "ASC"]] },
  pahali: { ad: "Fiyat (azalan)", sira: [["fiyat", "DESC"]] },
  puan:   { ad: "En beğenilen",   sira: [["ortPuan", "DESC"], ["yorumSayisi", "DESC"]] },
};

// ================= ANA SAYFA VE ARAMA =================

// Verilen metinlerden herhangi birinde aranan kelime geçiyor mu? (Türkçe harf farkı gözetmeden)
function metinlerdeGeciyor(metinler, aranan) {
  for (const metin of metinler) {
    if (girdi.aramaMetni(metin).includes(aranan)) {
      return true;
    }
  }
  return false;
}

// Arama sonuçları (?q=kazak)
// SQLite'ın LIKE'ı Türkçe harflerde büyük/küçük farkı gözetir ("çorap" yazınca "Çorap" çıkmaz).
// Bu yüzden karşılaştırmayı JavaScript'te aramaMetni() ile yapıyoruz (helpers/girdi.js).
async function aramaSonuclari(req, res, q) {
  const aranan = girdi.aramaMetni(q);

  // Ürün adında, açıklamasında ya da iplik türünde geçenler
  const hepsi = await Urun.findAll({
    where: { onayli: true },
    include: Kullanici,
    order: [["baslik", "ASC"]],
  });
  const urunler = [];
  for (const u of hepsi) {
    if (metinlerdeGeciyor([u.baslik, u.aciklama, u.iplik], aranan)) {
      urunler.push(u);
    }
  }

  // Mağaza adında ya da kullanıcı adında geçenler (mağazası olmayan üyeler çıkmaz), en fazla 8
  const saticilar = await Kullanici.findAll({ where: { magazaAdi: { [Op.ne]: null } } });
  const magazalar = [];
  for (const k of saticilar) {
    if (magazalar.length === 8) {
      break;
    }
    if (metinlerdeGeciyor([k.magazaAdi, k.kullaniciAdi], aranan)) {
      magazalar.push(k);
    }
  }

  return res.render("arama", { q: q, urunler: urunler, magazalar: magazalar });
}

async function anaSayfa(req, res, next) {
  try {
    // Arama kutusundan geldiyse (?q=kazak) arama sonuçlarını göster
    const q = girdi.yazi(req.query.q).slice(0, 100);
    if (q != "") {
      return aramaSonuclari(req, res, q);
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
    const sonYorumlar = await Yorum.findAll({
      include: [Kullanici, { model: Urun, where: { onayli: true } }],
      order: [["updatedAt", "DESC"]],
      limit: 3,
    });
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
}

// ================= ÜRÜN LİSTESİ =================

// Fiyat aralığı (?min=100&max=500) için where koşulu. Hiçbiri yoksa null.
function fiyatKosulu(min, max) {
  if (min > 0 && max > 0) {
    return { [Op.between]: [min, max] };
  }
  if (min > 0) {
    return { [Op.gte]: min };   // büyük eşit
  }
  if (max > 0) {
    return { [Op.lte]: max };   // küçük eşit
  }
  return null;
}

// Sıralama (?sirala=ucuz). Listede yoksa "yeni".
function siralamaSec(istenen) {
  // Object.hasOwn: sadece listede gerçekten olan anahtarlar ("constructor" gibi gizli özellikler değil)
  if (Object.hasOwn(SIRALAMALAR, istenen)) {
    return istenen;
  }
  return "yeni";
}

// Sayfa numarası (?sayfa=2). Geçersizse 1.
function sayfaNo(deger) {
  const sayfa = girdi.tamSayi(deger);
  // NaN > 0 da false olduğu için sayı olmayanlar da 1 olur.
  // Çok büyük sayı SQL'de hataya yol açıyordu, 10000 sınırı bu yüzden.
  if (sayfa > 0 && sayfa <= 10000) {
    return sayfa;
  }
  return 1;
}

// Boş bırakılan (0 ya da geçersiz) fiyat kutusu sayfada boş görünsün
function kutuDegeri(sayi) {
  if (sayi > 0) {
    return sayi;
  }
  return "";
}

// Bütün ürünler (/urunler) ya da bir kategori (/kategori/bere-ve-sapka)
async function urunler(req, res, next) {
  try {
    const kosul = { onayli: true };

    // Kategori sayfasıysa
    let kategori = null;
    if (req.params.slug) {
      if (!slugMu(req.params.slug)) {
        return next();
      }
      kategori = await Kategori.findOne({ where: { slug: req.params.slug } });
      if (!kategori) {
        return next();   // böyle kategori yok -> 404
      }
      kosul.kategoriId = kategori.id;
    }

    // Fiyat aralığı
    const min = girdi.tamSayi(req.query.min);
    const max = girdi.tamSayi(req.query.max);
    const fiyat = fiyatKosulu(min, max);
    if (fiyat !== null) {
      kosul.fiyat = fiyat;
    }

    // İplik türü (?iplik=Alpaka). Sadece listedeki değerler kabul edilir.
    let iplik = "";
    if (Urun.IPLIKLER.includes(req.query.iplik)) {
      iplik = req.query.iplik;
      kosul.iplik = iplik;
    }

    const sirala = siralamaSec(girdi.yazi(req.query.sirala));

    // Sayfalama: her sayfada 24 ürün
    const SAYFA_BASI = 24;
    const sayfa = sayfaNo(req.query.sayfa);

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
      min: kutuDegeri(min),
      max: kutuDegeri(max),
      iplik: iplik,
      IPLIKLER: Urun.IPLIKLER,
    });
  } catch (hata) {
    next(hata);
  }
}

// ================= ÜRÜN SAYFASI =================

// Onaysız ürünü sadece satıcısı ve admin görebilir
function urunuGorebilirMi(urun, ben) {
  if (urun.onayli) {
    return true;
  }
  if (!ben) {
    return false;
  }
  if (ben.id == urun.kullaniciId || ben.admin) {
    return true;
  }
  return false;
}

// Benzer ürünler: aynı kategorideki diğer ürünlerden rastgele 8 tane.
// Bu ürünün kendisi ve "mağazasından" bölümünde çıkanlar tekrar gösterilmez.
async function benzerUrunler(urun, saticininDigerleri) {
  const gosterilenler = [urun.id];
  for (const u of saticininDigerleri) {
    gosterilenler.push(u.id);
  }
  return Urun.findAll({
    where: { onayli: true, kategoriId: urun.kategoriId, id: { [Op.notIn]: gosterilenler } },   // notIn = listede olmayan
    include: Kullanici,
    order: Sequelize.fn("RANDOM"),   // her açılışta farklı ürünler gelsin
    limit: 8,
  });
}

async function urunSayfasi(req, res, next) {
  try {
    if (!slugMu(req.params.slug)) {
      return next();
    }
    const urun = await Urun.findOne({ where: { slug: req.params.slug }, include: [Kullanici, Kategori] });
    if (!urun) {
      return next();
    }

    const ben = req.session.kullanici;
    if (!urunuGorebilirMi(urun, ben)) {
      return next();
    }

    await urun.increment("goruntulenme"); // görüntülenme sayısı +1
    const yorumlar = await Yorum.findAll({ where: { urunId: urun.id }, include: Kullanici, order: [["updatedAt", "DESC"]] });
    const saticininDigerleri = await Urun.findAll({
      where: { onayli: true, kullaniciId: urun.kullaniciId, id: { [Op.ne]: urun.id } },   // ne = eşit değil
      include: Kullanici,
      limit: 4,
    });
    const benzerler = await benzerUrunler(urun, saticininDigerleri);
    const favoriSayisi = await urun.countFavorileyenler();   // ilişki (belongsToMany) fonksiyonu

    // Giriş yapan üye bu ürünü teslim aldıysa yorum yazabilir
    let yorumYazabilir = false;
    let benimYorum = null;
    if (ben) {
      const teslimAldi = await Siparis.findOne({ where: { urunId: urun.id, aliciId: ben.id, durum: "teslim" } });
      if (teslimAldi) {
        yorumYazabilir = true;
      }
      for (const yorum of yorumlar) {
        if (yorum.kullaniciId == ben.id) {
          benimYorum = yorum;
        }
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
}

// ================= MAĞAZALAR =================

async function magazalarSayfasi(req, res, next) {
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
}

async function magaza(req, res, next) {
  try {
    // Mağaza adresindeki kullanıcı adı: 1-50 karakter, harf/rakam/_ (değilse veritabanına sormadan 404)
    if (!girdi.kullaniciAdiMi(req.params.kullaniciAdi, 1, 50)) {
      return next();
    }
    const satici = await Kullanici.findOne({ where: { kullaniciAdi: req.params.kullaniciAdi } });
    if (!satici) {
      return next();
    }

    // Onay bekleyen ürünleri sadece mağaza sahibi görür
    let kendisiMi = false;
    if (req.session.isAuth && req.session.kullanici.id == satici.id) {
      kendisiMi = true;
    }
    const kosul = { kullaniciId: satici.id };
    if (!kendisiMi) {
      kosul.onayli = true;
    }
    const urunler = await Urun.findAll({ where: kosul, include: Kullanici, order: [["createdAt", "DESC"]] });

    // Mağazanın ürünlerine yazılmış yorumlar (Yorum -> Urun JOIN, ürünün satıcısı bu kişi)
    const yorumlar = await Yorum.findAll({
      include: [Kullanici, { model: Urun, where: { kullaniciId: satici.id } }],
      order: [["updatedAt", "DESC"]],
    });
    let toplamPuan = 0;
    for (const yorum of yorumlar) {
      toplamPuan = toplamPuan + yorum.puan;
    }
    let ortalama = 0;
    if (yorumlar.length > 0) {
      ortalama = toplamPuan / yorumlar.length;
    }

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
}

// ================= GALERİ, DUYURULAR =================

// /galeri -> bütün fotoğraflar, /galeri?album=İplikler -> sadece o albüm
async function galeri(req, res, next) {
  try {
    // Albüm sadece listedekilerden biri olabilir, değilse hepsi gösterilir
    let album = "";
    if (Galeri.ALBUMLER.includes(req.query.album)) {
      album = req.query.album;
    }

    const kosul = {};
    if (album) {
      kosul.album = album;
    }
    const resimler = await Galeri.findAll({
      where: kosul,
      include: Kullanici,              // fotoğraf bir örgücüye aitse mağaza adı da gelsin
      order: [["id", "DESC"]],         // en yeni en üstte
    });

    // Albüm düğmelerinde kaç fotoğraf olduğunu yazmak için
    const albumler = [];
    for (const ad of Galeri.ALBUMLER) {
      const sayi = await Galeri.count({ where: { album: ad } });
      albumler.push({ ad: ad, sayi: sayi });
    }
    const toplam = await Galeri.count();

    res.render("galeri", { resimler: resimler, albumler: albumler, album: album, toplam: toplam });
  } catch (hata) {
    next(hata);
  }
}

async function duyurularSayfasi(req, res, next) {
  try {
    const duyurular = await Duyuru.findAll({ order: [["tarih", "DESC"]] });
    res.render("duyurular", { duyurular: duyurular });
  } catch (hata) {
    next(hata);
  }
}

async function duyuruSayfasi(req, res, next) {
  try {
    if (!slugMu(req.params.slug)) {
      return next();
    }
    const duyuru = await Duyuru.findOne({ where: { slug: req.params.slug } });
    if (!duyuru) {
      return next();
    }
    res.render("duyuru", { duyuru: duyuru });
  } catch (hata) {
    next(hata);
  }
}

// ================= S.S.S. =================

async function sss(req, res, next) {
  try {
    const sorular = await Soru.findAll({ where: { yayinda: true }, order: [["id", "ASC"]] });
    res.render("sss", { sorular: sorular });
  } catch (hata) {
    next(hata);
  }
}

// Ziyaretçi soru gönderir -> admin cevaplayana kadar yayınlanmaz
async function soruGonder(req, res, next) {
  try {
    const soru = girdi.yazi(req.body.soru);

    // Aynı oturumdan 30 saniyede bir soru (art arda yüzlerce soru gönderilmesin)
    let bekle = false;
    if (req.session.sonSoru && Date.now() - req.session.sonSoru < 30 * 1000) {
      bekle = true;
    }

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
}

// ================= SİTE HARİTASI =================

// Site haritası sayfası (ziyaretçiler için): sitenin ağacı, alt dallar açılıp kapanır
async function siteHaritasi(req, res, next) {
  try {
    // required: false -> ürünü olmayan kategoriler de gelsin (LEFT JOIN)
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
      const resimler = await Galeri.findAll({ where: { album: ad }, order: [["id", "DESC"]] });
      albumler.push({ ad: ad, resimler: resimler });
    }
    res.render("site-haritasi", { kategoriler: kategoriler, magazalar: magazalar, duyurular: duyurular, albumler: albumler });
  } catch (hata) {
    next(hata);
  }
}

// XML'e yazılan metinde & < > " ' işaretleri kaçırılmalı (yoksa XML bozulur).
// "&" en başta değiştirilmeli: yoksa sonradan eklenen "&lt;" içindeki "&" de değişirdi.
function xmlKacir(metin) {
  let sonuc = String(metin);
  sonuc = sonuc.replaceAll("&", "&amp;");
  sonuc = sonuc.replaceAll("<", "&lt;");
  sonuc = sonuc.replaceAll(">", "&gt;");
  sonuc = sonuc.replaceAll('"', "&quot;");
  sonuc = sonuc.replaceAll("'", "&apos;");
  return sonuc;
}

// Bir adresin <url> bloğu
function xmlUrl(site, adres) {
  let xml = "  <url>\n";
  xml = xml + "    <loc>" + xmlKacir(site + adres.yol) + "</loc>\n";
  if (adres.tarih) {
    xml = xml + "    <lastmod>" + harita.xmlTarih(adres.tarih) + "</lastmod>\n";
  }
  xml = xml + "    <changefreq>" + adres.siklik + "</changefreq>\n";
  xml = xml + "    <priority>" + adres.oncelik + "</priority>\n";
  xml = xml + "  </url>\n";
  return xml;
}

// /sitemap.xml: arama motorları için (sitemaps.org biçimi).
// Tarayıcıda açılınca düz kod gibi görünmesin diye XML'e public/js/sitemap.js bağlı: betik <url>'leri okuyup
// tablo olarak çizer (Chrome 156'dan beri XSL ile süsleme çalışmıyor). Arama motorları betiği çalıştırmaz.
async function sitemapXml(req, res, next) {
  try {
    let site = process.env.SITE_ADRESI;
    if (!site) {
      site = req.protocol + "://" + req.get("host");   // "http://localhost:3000"
    }
    const gruplar = await harita.haritaGruplari();

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml = xml + "<!-- İlmek site haritası (arama motorları için) -->\n";
    xml = xml + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
    // Sadece tarayıcı için: XML'i okunur bir sayfa olarak çizen betik (XHTML ad alanında olduğu için harita etiketi sayılmaz)
    xml = xml + '  <script xmlns="http://www.w3.org/1999/xhtml" src="/js/sitemap.js"></script>\n';
    for (const grup of gruplar) {
      xml = xml + "\n  <!-- " + grup.ad + " (" + grup.adresler.length + ") -->\n";
      for (const adres of grup.adresler) {
        xml = xml + xmlUrl(site, adres);
      }
    }
    xml = xml + "</urlset>\n";
    res.type("application/xml").send(xml);
  } catch (hata) {
    next(hata);
  }
}

// ================= NABIZ =================
// public/js/site.js 15 saniyede bir çağırır.
// Ziyaretçi sayfada durduğu sürece "çevrimiçi" sayılsın diye. Cevapta güncel online sayısı döner.
function nabiz(req, res) {
  canli.buradayim(req);   // giriş yaptıysa hesabıyla, yoksa misafir olarak "şu an burada"
  res.json({ online: canli.onlineSayisi() });
}

// Sol taraf route'ların kullandığı ad (controllerUser.urun), sağ taraf bu dosyadaki fonksiyon.
// Bazılarının adı farklı: fonksiyonun içinde aynı adlı bir değişken var (const urun = ...), karışmasın.
module.exports = {
  anaSayfa: anaSayfa,
  urunler: urunler,
  urun: urunSayfasi,
  magazalar: magazalarSayfasi,
  magaza: magaza,
  galeri: galeri,
  duyurular: duyurularSayfasi,
  duyuru: duyuruSayfasi,
  sss,
  soruGonder,
  siteHaritasi,
  sitemapXml,
  nabiz,
};
