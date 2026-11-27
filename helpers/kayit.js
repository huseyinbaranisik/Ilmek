// İşlem kaydına (models/kayit.js) bir satır yazar.
// Örnek: await kaydet(req, "urun-onay", "Örgü Yastık Kılıfı onaylandı");
// Kayıt yazılamazsa asıl işlem yarıda kalmasın diye hata sadece konsola yazılır.
const Kayit = require("../models/kayit");

async function kaydet(req, islem, ayrinti, kullaniciId) {
  try {
    // Kim yaptı? Giriş yapmışsa oturumdaki kullanıcı, değilse verilen id (ör. hatalı girişte boş)
    if (kullaniciId === undefined) kullaniciId = req.session.kullanici ? req.session.kullanici.id : null;
    await Kayit.create({
      islem: islem,
      ayrinti: (ayrinti || "").slice(0, 300),
      ip: (req.ip || "").replace(/^::ffff:/, ""),   // "::ffff:127.0.0.1" -> "127.0.0.1" (IPv4 adresin IPv6 yazımı)
      kullaniciId: kullaniciId,
    });
  } catch (hata) {
    console.log("İşlem kaydı yazılamadı:", hata.message);
  }
}

module.exports = kaydet;
