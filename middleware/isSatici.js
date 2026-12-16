// Sadece mağazası olan (admin onaylı) üyeleri geçirir. isAuth'tan SONRA kullanılır.
// res.locals.saticiyim middleware/locals.js'te veritabanından okunur.
// Mağazası olmayan üye ürün ekleyemez, başvuru sayfasına yönlenir.
function isSatici(req, res, next) {
  if (res.locals.saticiyim) {
    return next();
  }
  req.session.mesaj = { tur: "uyari", metin: "Ürün satmak için önce mağaza açman gerekiyor. Başvurun admin onayından sonra açılır." };
  res.redirect("/hesap/magaza-basvuru");
}

module.exports = isSatici;
