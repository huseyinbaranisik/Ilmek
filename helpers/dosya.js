const fs = require("fs");
const path = require("path");

function dosyaSil(adres) {
  if (!adres || !adres.startsWith("/img/yuklenen/")) {
    return;
  }
  const dosya = path.join(__dirname, "../public", adres);
  fs.unlink(dosya, function (hata) {
    if (hata) {
      console.log("Dosya silinemedi:", dosya);
    }
  });
}

function yukleneniSil(req) {
  if (req.file) {
    dosyaSil("/img/yuklenen/" + req.file.filename);
  }
}

module.exports = {
  dosyaSil: dosyaSil,
  yukleneniSil: yukleneniSil,
};
