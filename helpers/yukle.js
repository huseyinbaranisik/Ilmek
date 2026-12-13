// ============================================================
//  helpers/yukle.js - Resim yükleme (multer)
//  Ürün ve galeri resimleri public/img/yuklenen/ klasörüne kaydedilir.
//  Veritabanına dosyanın kendisi değil, sadece adresi (URL) yazılır: "/img/yuklenen/123.jpg"
// ============================================================
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const resimUzantilari = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

const yukle = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, "../public/img/yuklenen"),
    // Dosya adı çakışmasın diye: zaman + rastgele sayı + uzantı
    filename: (req, dosya, cb) => cb(null, Date.now() + "-" + Math.round(Math.random() * 1e6) + path.extname(dosya.originalname).toLowerCase()),
  }),
  limits: { fileSize: 5 * 1024 * 1024 }, // en fazla 5 MB (aşılırsa index.js'teki hata yakalayıcı mesaj gösterir)
  fileFilter: (req, dosya, cb) => {       // uzantı ve tarayıcının söylediği tür resim olmalı
    const uzantiTamam = resimUzantilari.includes(path.extname(dosya.originalname).toLowerCase());
    const tamam = uzantiTamam && dosya.mimetype.startsWith("image/");
    if (!tamam) req.resimHatali = true;   // dosya seçilmiş ama resim değil (hiç seçilmemesinden ayırmak için)
    cb(null, tamam);
  },
});

// Dosyanın ilk baytlarına bakar: gerçekten JPG, PNG, GIF ya da WEBP mi?
// Uzantı ve tür tarayıcıdan gelir, değiştirilebilir; dosyanın içeriği ise yalan söylemez.
function resimMi(dosyaYolu) {
  const bas = Buffer.alloc(12);
  const fd = fs.openSync(dosyaYolu, "r");
  fs.readSync(fd, bas, 0, 12, 0);
  fs.closeSync(fd);
  const hex = bas.toString("hex");
  return hex.startsWith("ffd8ff")                  // JPG
    || hex.startsWith("89504e47")                  // PNG
    || hex.startsWith("47494638")                  // GIF
    || (bas.toString("ascii", 0, 4) === "RIFF" && bas.toString("ascii", 8, 12) === "WEBP");  // WEBP
}

// Route'larda kullanılan middleware: tek resim yükler, içeriği resim değilse dosyayı siler.
// Örnek: router.post("/urun/yeni", resimYukle, hesapController.urunKaydet)
function resimYukle(req, res, next) {
  yukle.single("resim")(req, res, (hata) => {
    if (hata) return next(hata);   // ör. 5 MB'ı aştı -> index.js'teki hata yakalayıcı
    if (req.file && !resimMi(req.file.path)) {
      fs.unlink(req.file.path, () => {});
      req.file = undefined;        // controller "geçerli bir resim seçin" der
      req.resimHatali = true;
    }
    next();
  });
}

module.exports = resimYukle;
