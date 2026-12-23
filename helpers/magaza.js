const Op = require("sequelize").Op;
const Kullanici = require("../models/kullanici");
const Basvuru = require("../models/basvuru");

function kucult(ad) {
  return ad.trim().toLocaleLowerCase("tr");
}

async function magazaAdiAlinmis(ad, kullaniciId) {
  const aranan = kucult(ad);

  const magazalar = await Kullanici.findAll({
    where: { magazaAdi: { [Op.ne]: null }, id: { [Op.ne]: kullaniciId } },
    attributes: ["magazaAdi"],
  });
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
