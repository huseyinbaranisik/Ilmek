const multer = require("multer");
const path = require("path");
const fs = require("fs");

const resimUzantilari = [".jpg", ".jpeg", ".png", ".webp", ".gif"];

function dosyaAdiVer(req, dosya, cb) {
  const uzanti = path.extname(dosya.originalname).toLowerCase();
  const rastgele = Math.round(Math.random() * 1e6);
  const yeniAd = Date.now() + "-" + rastgele + uzanti;
  cb(null, yeniAd);
}

function resimFiltresi(req, dosya, cb) {
  const uzanti = path.extname(dosya.originalname).toLowerCase();
  const uzantiTamam = resimUzantilari.includes(uzanti);
  const tamam = uzantiTamam && dosya.mimetype.startsWith("image/");
  if (!tamam) {
    req.resimHatali = true;
  }
  cb(null, tamam);
}

const yukle = multer({
  storage: multer.diskStorage({
    destination: path.join(__dirname, "../public/img/yuklenen"),
    filename: dosyaAdiVer,
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: resimFiltresi,
});

function resimMi(dosyaYolu) {
  const bas = Buffer.alloc(12);
  const fd = fs.openSync(dosyaYolu, "r");
  fs.readSync(fd, bas, 0, 12, 0);
  fs.closeSync(fd);

  const hex = bas.toString("hex");
  if (hex.startsWith("ffd8ff")) return true;
  if (hex.startsWith("89504e47")) return true;
  if (hex.startsWith("47494638")) return true;

  const ilkDort = bas.toString("ascii", 0, 4);
  const sekizOnIki = bas.toString("ascii", 8, 12);
  if (ilkDort === "RIFF" && sekizOnIki === "WEBP") return true;

  return false;
}

function resimYukle(req, res, next) {
  const tekResim = yukle.single("resim");

  function yuklemeBitti(hata) {
    if (hata) {
      return next(hata);
    }
    if (req.file && !resimMi(req.file.path)) {
      fs.unlink(req.file.path, function () {});
      req.file = undefined;
      req.resimHatali = true;
    }
    next();
  }

  tekResim(req, res, yuklemeBitti);
}

module.exports = resimYukle;
