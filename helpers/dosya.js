// Yüklenen bir resim dosyasını klasörden siler.
// Sadece public/img/yuklenen/ içindekiler silinir; örnek fotoğraflar (img/galeri, img/urunler) projenin parçası.
// Örnek: dosyaSil("/img/yuklenen/1732-4821.jpg")  (veritabanındaki adresle çağrılır)
const fs = require("fs");
const path = require("path");

function dosyaSil(adres) {
  if (!adres || !adres.startsWith("/img/yuklenen/")) return;
  const dosya = path.join(__dirname, "../public", adres);
  fs.unlink(dosya, (hata) => {
    if (hata) console.log("Dosya silinemedi:", dosya);
  });
}

// multer'ın az önce kaydettiği dosyayı siler (form hatalı çıkarsa dosya boşta kalmasın)
function yukleneniSil(req) {
  if (req.file) dosyaSil("/img/yuklenen/" + req.file.filename);
}

module.exports = { dosyaSil, yukleneniSil };
