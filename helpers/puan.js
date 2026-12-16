// Bir ürünün ortalama puanını ve yorum sayısını yeniden hesaplar.
// Yorum eklenince, güncellenince ya da silinince çağrılır.
const Urun = require("../models/urun");
const Yorum = require("../models/yorum");

async function puanGuncelle(urunId) {
  const yorumlar = await Yorum.findAll({ where: { urunId: urunId }, raw: true });

  let toplam = 0;
  for (const yorum of yorumlar) {
    toplam = toplam + yorum.puan;
  }

  let ortalama = 0;               // hiç yorum yoksa 0
  if (yorumlar.length > 0) {
    ortalama = toplam / yorumlar.length;
  }

  await Urun.update(
    { ortPuan: ortalama, yorumSayisi: yorumlar.length },
    { where: { id: urunId } }
  );
}

module.exports = puanGuncelle;
