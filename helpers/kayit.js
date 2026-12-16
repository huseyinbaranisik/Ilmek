// İşlem kaydına (models/kayit.js) bir satır yazar.
// Örnek: await kaydet(req, "urun-onay", "Örgü Yastık Kılıfı onaylandı");
// Kayıt yazılamazsa asıl işlem yarıda kalmasın diye hata sadece konsola yazılır.
const Kayit = require("../models/kayit");

// "::ffff:127.0.0.1" -> "127.0.0.1" (IPv4 adresin IPv6 yazımı)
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
    // Kim yaptı? Verilmediyse: giriş yapmışsa oturumdaki kullanıcı, değilse boş (null)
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
      ayrinti: ayrinti.slice(0, 300),   // en fazla 300 karakter
      ip: sadeIp(req),
      kullaniciId: kullaniciId,
    });
  } catch (hata) {
    console.log("İşlem kaydı yazılamadı:", hata.message);
  }
}

module.exports = kaydet;
