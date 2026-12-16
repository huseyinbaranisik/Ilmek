// ============================================================
//  helpers/yukle.js - Resim yükleme (multer)
//  Ürün ve galeri resimleri public/img/yuklenen/ klasörüne kaydedilir.
//  Veritabanına dosyanın kendisi değil, sadece adresi (URL) yazılır: "/img/yuklenen/123.jpg"
// ============================================================
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const resimUzantilari = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

// Dosya adı çakışmasın diye: zaman + rastgele sayı + uzantı. Örnek: "1732-4821.jpg"
function dosyaAdiVer(req, dosya, cb) {
  const uzanti = path.extname(dosya.originalname).toLowerCase();
  const rastgele = Math.round(Math.random() * 1e6);
  const yeniAd = Date.now() + "-" + rastgele + uzanti;
  cb(null, yeniAd);
}

// Uzantı ve tarayıcının söylediği tür resim olmalı
function resimFiltresi(req, dosya, cb) {
  const uzanti = path.extname(dosya.originalname).toLowerCase();
  const uzantiTamam = resimUzantilari.includes(uzanti);
  const tamam = uzantiTamam && dosya.mimetype.startsWith("image/");
  if (!tamam) {
    req.resimHatali = true;   // dosya seçilmiş ama resim değil (hiç seçilmemesinden ayırmak için)
  }
  cb(null, tamam);            // false -> multer dosyayı kaydetmez
}

const yukle = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, "../public/img/yuklenen"),
    filename: dosyaAdiVer,
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // en fazla 5 MB (aşılırsa index.js'teki hata yakalayıcı mesaj gösterir)
  fileFilter: resimFiltresi,
});

// Dosyanın ilk baytlarına bakar: gerçekten JPG, PNG, GIF ya da WEBP mi?
// Uzantı ve tür tarayıcıdan gelir, değiştirilebilir; dosyanın içeriği ise yalan söylemez.
function resimMi(dosyaYolu) {
  // Dosyanın ilk 12 baytını oku
  const bas = Buffer.alloc(12);
  const fd = fs.openSync(dosyaYolu, "r");
  fs.readSync(fd, bas, 0, 12, 0);
  fs.closeSync(fd);

  const hex = bas.toString("hex");   // baytların 16'lık yazımı: "ffd8ffe0..."
  if (hex.startsWith("ffd8ff")) return true;     // JPG
  if (hex.startsWith("89504e47")) return true;   // PNG
  if (hex.startsWith("47494638")) return true;   // GIF

  // WEBP: ilk 4 bayt "RIFF", 8-12. baytlar "WEBP"
  const ilkDort = bas.toString("ascii", 0, 4);
  const sekizOnIki = bas.toString("ascii", 8, 12);
  if (ilkDort === "RIFF" && sekizOnIki === "WEBP") return true;

  return false;
}

// Route'larda kullanılan middleware: tek resim yükler, içeriği resim değilse dosyayı siler.
// Örnek: router.post("/urun/yeni", resimYukle, hesapController.urunKaydet)
function resimYukle(req, res, next) {
  const tekResim = yukle.single("resim");   // formdaki name="resim" alanı

  function yuklemeBitti(hata) {
    if (hata) {
      return next(hata);   // ör. 5 MB'ı aştı -> index.js'teki hata yakalayıcı
    }
    if (req.file && !resimMi(req.file.path)) {
      fs.unlink(req.file.path, function () {});
      req.file = undefined;        // controller "geçerli bir resim seçin" der
      req.resimHatali = true;
    }
    next();
  }

  tekResim(req, res, yuklemeBitti);
}

module.exports = resimYukle;
