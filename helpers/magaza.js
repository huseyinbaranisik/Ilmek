// Mağaza adı başka birinde var mı? (büyük/küçük harf fark etmez)
// Hem açık mağazalara hem onay bekleyen başvurulara bakar: iki kişi aynı adı isteyemesin.
// Başvuru gönderirken, admin onaylarken ve satıcı adını değiştirirken kullanılır.
//
// Not: SQLite'ın lower() fonksiyonu sadece İngilizce harfleri küçültür ("İ", "Ş" olduğu gibi kalır).
// Bu yüzden karşılaştırmayı JavaScript'te Türkçe kurallarla yapıyoruz: toLocaleLowerCase("tr").
// Mağaza sayısı az olduğu için adların hepsini çekmek sorun değil.
const { Op } = require("sequelize");
const Kullanici = require("../models/kullanici");
const Basvuru = require("../models/basvuru");

function kucult(ad) {
  return ad.trim().toLocaleLowerCase("tr");
}

async function magazaAdiAlinmis(ad, kullaniciId) {
  const aranan = kucult(ad);
  const magazalar = await Kullanici.findAll({ where: { magazaAdi: { [Op.ne]: null }, id: { [Op.ne]: kullaniciId } }, attributes: ["magazaAdi"] });
  const bekleyenler = await Basvuru.findAll({ where: { durum: "bekliyor", kullaniciId: { [Op.ne]: kullaniciId } }, attributes: ["magazaAdi"] });
  return [...magazalar, ...bekleyenler].some((k) => kucult(k.magazaAdi) === aranan);
}

module.exports = { magazaAdiAlinmis };
