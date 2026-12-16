// ============================================================
//  helpers/slugfield.js - Slugify (dersteki helpers/slugfield.js ile aynı)
//  "Çılgın Şubat Konseri!" -> "cilgin-subat-konseri"
// ============================================================
const slugify = require("slugify");

const options = {
  replacement: "-",  // boşlukların yerine "-"
  lower: true,       // küçük harfe çevir
  strict: true,      // harf, rakam ve "-" dışındakileri sil
  locale: "tr",      // Türkçe harfleri doğru çevir (ı -> i, ş -> s ...)
  trim: true,        // baştaki ve sondaki "-" leri sil
};

function slugField(str) {
  // slugify "&" işaretini İngilizce "and" yapar. Türkçe "ve" olsun: "Bere & Şapka" -> "bere-ve-sapka"
  // "%" ve "₺" de İngilizceye çevriliyor: "%100 Yün" -> "yuzde-100-yun", "150₺" -> "150-tl"
  let metin = str.replaceAll("&", " ve ");
  metin = metin.replaceAll("%", " yüzde ");
  metin = metin.replaceAll("₺", " tl ");

  let slug = slugify(metin, options);

  // En fazla 100 karakter: çok uzun slug'ı adres kontrolü (controller/user.js -> slugMu) kabul etmez
  slug = slug.slice(0, 100);

  // Kesince sonda "-" kalabilir: "kirmizi-" -> "kirmizi"
  while (slug.endsWith("-")) {
    slug = slug.slice(0, -1);
  }

  // Hiç harf kalmadıysa (ör. "!!!") boş adres olmasın
  if (slug === "") {
    slug = "icerik";
  }
  return slug;
}

// Aynı slug veritabanında varsa sonuna -2, -3 ... ekler ("kor", "kor-2")
async function benzersizSlug(Model, str) {
  const temel = slugField(str);
  let slug = temel;
  let sira = 2;

  let ayniSlug = await Model.findOne({ where: { slug: slug } });
  while (ayniSlug) {
    slug = temel + "-" + sira;
    sira = sira + 1;
    ayniSlug = await Model.findOne({ where: { slug: slug } });
  }
  return slug;
}

module.exports = {
  slugField: slugField,
  benzersizSlug: benzersizSlug,
};
