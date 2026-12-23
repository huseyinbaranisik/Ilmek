const express = require("express");
const path = require("path");
const bodyParser = require("body-parser");
const csurf = require("csurf");
const helmet = require("helmet");

const db = require("./data/db");
const configSession = require("./middleware/config_Session");
const csrfToken = require("./middleware/csrf");
const locals = require("./middleware/locals");
const dummydata = require("./models/dummy-data");

const Rol = require("./models/rol");
const Kullanici = require("./models/kullanici");
const Kategori = require("./models/kategori");
const Urun = require("./models/urun");
const Siparis = require("./models/siparis");
const Yorum = require("./models/yorum");
const Galeri = require("./models/galeri");
const Kayit = require("./models/kayit");
const Basvuru = require("./models/basvuru");
const Mesaj = require("./models/mesaj");

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "script-src": ["'self'", "'unsafe-inline'"],
      "script-src-attr": ["'unsafe-inline'"],
      "img-src": ["'self'", "data:", "blob:"],
      "upgrade-insecure-requests": null,
    },
  },
}));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

function sifirKarakteriniEngelle(req, res, next) {
  if (req.url.includes("%00")) {
    req.url = "/sayfa-yok";
  }
  next();
}
app.use(sifirKarakteriniEngelle);

app.use(express.static(path.join(__dirname, "public")));
app.use("/vendor/bootstrap", express.static(path.join(__dirname, "node_modules/bootstrap/dist")));
app.use("/vendor/icons", express.static(path.join(__dirname, "node_modules/bootstrap-icons/font")));
app.use("/vendor/inter", express.static(path.join(__dirname, "node_modules/@fontsource-variable/inter")));
app.use("/vendor/fraunces", express.static(path.join(__dirname, "node_modules/@fontsource-variable/fraunces")));

function bosBodyDuzelt(req, res, next) {
  if (!req.body) {
    req.body = {};
  }
  next();
}

app.use(configSession);
app.use(locals);
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(bosBodyDuzelt);
app.use(csurf());
app.use(csrfToken);

const userRouter = require("./routes/user");
const authRouter = require("./routes/auth");
const hesapRouter = require("./routes/hesap");
const adminRouter = require("./routes/admin");
const sepetRouter = require("./routes/sepet");
app.use("/auth", authRouter);
app.use("/hesap", hesapRouter);
app.use("/admin", adminRouter);
app.use("/", sepetRouter);
app.use("/", userRouter);

Rol.hasMany(Kullanici, { foreignKey: { allowNull: false, defaultValue: 2 }, onDelete: "RESTRICT" });
Kullanici.belongsTo(Rol);

Kategori.hasMany(Urun);
Urun.belongsTo(Kategori);

Kullanici.hasMany(Urun, { onDelete: "CASCADE" });
Urun.belongsTo(Kullanici);

Urun.hasMany(Yorum, { onDelete: "CASCADE" });
Yorum.belongsTo(Urun);
Kullanici.hasMany(Yorum, { onDelete: "CASCADE" });
Yorum.belongsTo(Kullanici);

Urun.hasMany(Siparis, { onDelete: "RESTRICT" });
Siparis.belongsTo(Urun);
Siparis.belongsTo(Kullanici, { as: "alici", foreignKey: "aliciId" });
Siparis.belongsTo(Kullanici, { as: "satici", foreignKey: "saticiId" });

Kullanici.belongsToMany(Urun, { through: "favori", as: { singular: "favori", plural: "favoriler" } });
Urun.belongsToMany(Kullanici, { through: "favori", as: { singular: "favorileyen", plural: "favorileyenler" } });

Kullanici.hasMany(Galeri, { onDelete: "SET NULL" });
Galeri.belongsTo(Kullanici);

Kullanici.hasMany(Kayit, { onDelete: "SET NULL" });
Kayit.belongsTo(Kullanici);

Kullanici.hasMany(Basvuru, { onDelete: "CASCADE" });
Basvuru.belongsTo(Kullanici);

Siparis.hasMany(Mesaj, { onDelete: "CASCADE" });
Mesaj.belongsTo(Siparis);
Kullanici.hasMany(Mesaj, { foreignKey: "gonderenId", onDelete: "CASCADE" });
Mesaj.belongsTo(Kullanici, { as: "gonderen", foreignKey: "gonderenId" });

function sayfaYok(req, res) {
  res.status(404).render("hata", { baslik: "Sayfa bulunamadı", aciklama: "Aradığınız sayfa yok ya da kaldırılmış." });
}
app.use(sayfaYok);

function hataYakala(hata, req, res, next) {
  if (req.csrfToken) {
    res.locals.csrfToken = req.csrfToken();
  } else {
    res.locals.csrfToken = "";
  }

  if (hata.code === "EBADCSRFTOKEN") {
    return res.status(403).render("hata", { baslik: "Güvenlik hatası", aciklama: "Form doğrulanamadı (CSRF). Sayfayı yenileyip tekrar deneyin." });
  }
  if (hata.code === "LIMIT_FILE_SIZE") {
    req.session.mesaj = { tur: "hata", metin: "Resim en fazla 5 MB olabilir. Daha küçük bir resim seçin." };
    return res.redirect(req.originalUrl.split("?")[0]);
  }
  if (hata.type === "entity.too.large") {
    return res.status(413).render("hata", { baslik: "Gönderilen metin çok uzun", aciklama: "Formdaki yazıyı kısaltıp tekrar deneyin." });
  }
  if (hata.name === "SequelizeUniqueConstraintError") {
    return res.status(409).render("hata", { baslik: "Bu kayıt zaten var", aciklama: "Aynı form iki kez gönderilmiş olabilir. Önceki sayfaya dönüp kontrol edin." });
  }
  const istekHatasi = hata.status >= 400 && hata.status < 500;
  if (hata.name === "MulterError" || istekHatasi) {
    let durumKodu = 400;
    if (hata.status) {
      durumKodu = hata.status;
    }
    return res.status(durumKodu).render("hata", { baslik: "İstek okunamadı", aciklama: "Adres ya da gönderilen form bozuk görünüyor. Sayfayı yenileyip tekrar deneyin." });
  }
  console.log("Hata:", hata);
  res.status(500).render("hata", { baslik: "Bir hata oluştu", aciklama: "İşlem sırasında beklenmeyen bir hata oldu." });
}
app.use(hataYakala);

let PORT = process.env.PORT;
if (!PORT) {
  PORT = 3000;
}

async function baslat() {
  await db.sync();
  await dummydata();
  app.listen(PORT, function () {
    console.log("İlmek çalışıyor: http://localhost:" + PORT);
  });
}
baslat();
