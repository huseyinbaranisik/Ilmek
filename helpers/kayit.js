const Kayit = require("../models/kayit");

function sadeIp(req) {
  let ip = req.ip;
  if (!ip) {
    ip = "";
  }
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice("::ffff:".length);
  }
  return ip;
}

async function kaydet(req, islem, ayrinti, kullaniciId) {
  try {
    if (kullaniciId === undefined) {
      if (req.session.kullanici) {
        kullaniciId = req.session.kullanici.id;
      } else {
        kullaniciId = null;
      }
    }

    if (!ayrinti) {
      ayrinti = "";
    }

    await Kayit.create({
      islem: islem,
      ayrinti: ayrinti.slice(0, 300),
      ip: sadeIp(req),
      kullaniciId: kullaniciId,
    });
  } catch (hata) {
    console.log("İşlem kaydı yazılamadı:", hata.message);
  }
}

module.exports = kaydet;
