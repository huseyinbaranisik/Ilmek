function isSatici(req, res, next) {
  if (res.locals.saticiyim) {
    return next();
  }
  req.session.mesaj = { tur: "uyari", metin: "Ürün satmak için önce mağaza açman gerekiyor. Başvurun admin onayından sonra açılır." };
  res.redirect("/hesap/magaza-basvuru");
}

module.exports = isSatici;
