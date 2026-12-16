// Mağaza adı başka birinde var mı? (büyük/küçük harf fark etmez)
// Hem açık mağazalara hem onay bekleyen başvurulara bakar: iki kişi aynı adı isteyemesin.
// Başvuru gönderirken, admin onaylarken ve satıcı adını değiştirirken kullanılır.
//
// Not: SQLite'ın lower() fonksiyonu sadece İngilizce harfleri küçültür ("İ", "Ş" olduğu gibi kalır).
// Bu yüzden karşılaştırmayı JavaScript'te Türkçe kurallarla yapıyoruz: toLocaleLowerCase("tr").
// Mağaza sayısı az olduğu için adların hepsini çekmek sorun değil.
const Op = require("sequelize").Op;   // Op.ne = "eşit değil" (SQL'de !=)
const Kullanici = require("../models/kullanici");
const Basvuru = require("../models/basvuru");

function kucult(ad) {
  return ad.trim().toLocaleLowerCase("tr");
}

// kullaniciId: adı soran kişi. Kendi mağazası ya da kendi başvurusu "alınmış" sayılmaz.
async function magazaAdiAlinmis(ad, kullaniciId) {
  const aranan = kucult(ad);

  // Mağazası olan diğer kullanıcılar
  const magazalar = await Kullanici.findAll({
    where: { magazaAdi: { [Op.ne]: null }, id: { [Op.ne]: kullaniciId } },
    attributes: ["magazaAdi"],
  });
  // Onay bekleyen diğer başvurular
  const bekleyenler = await Basvuru.findAll({
    where: { durum: "bekliyor", kullaniciId: { [Op.ne]: kullaniciId } },
    attributes: ["magazaAdi"],
  });

  for (const magaza of magazalar) {
    if (kucult(magaza.magazaAdi) === aranan) {
      return true;
    }
  }
  for (const basvuru of bekleyenler) {
    if (kucult(basvuru.magazaAdi) === aranan) {
      return true;
    }
  }
  return false;
}

module.exports = {
  magazaAdiAlinmis: magazaAdiAlinmis,
};
