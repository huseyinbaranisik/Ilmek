// ============================================================
//  İLMEK - El örgüsü ürünler pazarı
//  MYAZ470 İnternet ve Web Programlama dönem projesi
//
//  Çalıştırmak için:  npm install   ->   npm start
//  Adres:             http://localhost:3000
//  Yönetici girişi:   admin / admin123      Örnek satıcı: ayse / 123456      Örnek alıcı: can / 123456
//
//  Klasörler (derste kullanılan yapı):
//    data/db.js     -> veritabanı bağlantısı (Sequelize)
//    models/        -> tablolar (Sequelize modelleri)
//    routes/        -> hangi adres hangi fonksiyona gidecek
//    controller/    -> o adreste ne yapılacak
//    middleware/    -> her istekte ya da bazı isteklerde araya giren fonksiyonlar
//    helpers/       -> slugify, resim yükleme, online sayacı gibi yardımcılar
//    views/         -> EJS sayfaları
// ============================================================
const express = require("express");
const path = require("path");
const bodyParser = require("body-parser"); // post edilen form verilerini req.body'ye koyar
const csurf = require("csurf");            // CSRF koruması
const helmet = require("helmet");          // güvenlik başlıkları (HTTP headers)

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

// ---------- Güvenlik başlıkları (helmet) ----------
// Her cevaba tarayıcıya "bu siteyi nasıl koru" diyen başlıklar ekler:
//  - Content-Security-Policy: sayfa sadece kendi sunucumuzdan betik, stil, resim, yazı tipi yükleyebilir.
//    Başka bir siteden betik eklenemez (XSS'e karşı ikinci kat koruma).
//  - X-Frame-Options / frame-ancestors: site başka bir sitenin içinde (iframe) açılamaz (clickjacking).
//  - X-Content-Type-Options: nosniff, Referrer-Policy ... ve "X-Powered-By: Express" başlığını gizler.
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      "script-src": ["'self'", "'unsafe-inline'"],   // sayfalardaki küçük <script> blokları için
      "script-src-attr": ["'unsafe-inline'"],         // onsubmit="return confirm(...)" gibi olaylar için
      "img-src": ["'self'", "data:", "blob:"],        // blob: ürün formundaki resim önizlemesi
      "upgrade-insecure-requests": null,              // yerelde http çalışıyoruz, https'e zorlama
    },
  },
}));

// ---------- Görünüm motoru ----------
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// ---------- Adreste %00 ----------
// Görünmeyen \0 karakteri içeren adres gerçek bir sayfa olamaz, SQLite sorgusunda da hata verir: 404'e gönder
function sifirKarakteriniEngelle(req, res, next) {
  if (req.url.includes("%00")) {
    req.url = "/sayfa-yok";   // böyle bir route yok -> 404
  }
  next();
}
app.use(sifirKarakteriniEngelle);

// ---------- Statik dosyalar (css, js, resimler) ----------
app.use(express.static(path.join(__dirname, "public")));
app.use("/vendor/bootstrap", express.static(path.join(__dirname, "node_modules/bootstrap/dist")));
app.use("/vendor/icons", express.static(path.join(__dirname, "node_modules/bootstrap-icons/font")));
app.use("/vendor/inter", express.static(path.join(__dirname, "node_modules/@fontsource-variable/inter")));       // yazı tipleri
app.use("/vendor/fraunces", express.static(path.join(__dirname, "node_modules/@fontsource-variable/fraunces")));

// ---------- Middleware ----------
// Express 5'te form olmadan gelen POST'ta req.body tanımsız (undefined) olur; boş nesne yapıyoruz
function bosBodyDuzelt(req, res, next) {
  if (!req.body) {
    req.body = {};
  }
  next();
}

app.use(configSession);                             // oturum (session)
app.use(locals);                                    // sayaçlar ve ortak değişkenler (form okunamazsa hata sayfası da bunları kullanır)
app.use(bodyParser.urlencoded({ extended: true })); // form verileri
app.use(bodyParser.json());                         // fetch ile gönderilen JSON (favori, nabız)
app.use(bosBodyDuzelt);                             // form dışı gönderimde body boş kalmasın (yukarıda)
app.use(csurf());                                   // her POST isteğinde CSRF anahtarını kontrol et
app.use(csrfToken);                                 // anahtarı sayfalara gönder

// ---------- Routes ----------
const userRouter = require("./routes/user");
const authRouter = require("./routes/auth");
const hesapRouter = require("./routes/hesap");
const adminRouter = require("./routes/admin");
const sepetRouter = require("./routes/sepet");
app.use("/auth", authRouter);    // giriş, kayıt, çıkış
app.use("/hesap", hesapRouter);  // üyelerin işlemleri (ürün ekleme, gelen siparişler, yorum, favori)
app.use("/admin", adminRouter);  // admin paneli
app.use("/", sepetRouter);       // sepet, ödeme, sipariş sorgulama (misafir de kullanır)
app.use("/", userRouter);        // herkesin (misafirlerin de) görebildiği sayfalar

// ---------- İlişkiler ----------
// Bir rolün çok kullanıcısı olur, her kullanıcının bir rolü vardır (1 = Admin, 2 = Üye)
Rol.hasMany(Kullanici, { foreignKey: { allowNull: false, defaultValue: 2 }, onDelete: "RESTRICT" });
Kullanici.belongsTo(Rol);

// Bir kategoride çok ürün olur
Kategori.hasMany(Urun);
Urun.belongsTo(Kategori);

// Bir üye (satıcı) çok ürün ekleyebilir. urun.kullanici = ürünün satıcısı
Kullanici.hasMany(Urun, { onDelete: "CASCADE" });
Urun.belongsTo(Kullanici);

// Yorumlar: bir ürünün de, bir üyenin de çok yorumu olur
Urun.hasMany(Yorum, { onDelete: "CASCADE" });       // ürün silinince yorumları da silinir
Yorum.belongsTo(Urun);
Kullanici.hasMany(Yorum, { onDelete: "CASCADE" });
Yorum.belongsTo(Kullanici);

// Siparişler: bir siparişin bir ürünü ve bir satıcısı vardır.
// Alıcı üye ise aliciId dolu olur, misafir ise boş (null) kalır.
// Alıcı ve satıcı ikisi de Kullanici tablosunda olduğu için "as" ile isim veriyoruz.
// RESTRICT: siparişi olan ürün veritabanından silinemez (ödenmiş siparişler kaybolmasın).
// Satıcı silmek isteyince ürün sadece satıştan kaldırılır (controller/hesap.js -> urunSil).
Urun.hasMany(Siparis, { onDelete: "RESTRICT" });
Siparis.belongsTo(Urun);
Siparis.belongsTo(Kullanici, { as: "alici", foreignKey: "aliciId" });
Siparis.belongsTo(Kullanici, { as: "satici", foreignKey: "saticiId" });

// Favoriler (çoka çok): bir üye çok ürünü favoriler, bir ürünü çok üye favoriler.
// Sequelize "favori" adında ara tablo oluşturur. "as" sayesinde uye.addFavori(urun),
// uye.hasFavori(urun), uye.getFavoriler() fonksiyonları kendiliğinden oluşur.
Kullanici.belongsToMany(Urun, { through: "favori", as: { singular: "favori", plural: "favoriler" } });
Urun.belongsToMany(Kullanici, { through: "favori", as: { singular: "favorileyen", plural: "favorileyenler" } });

// Galeri fotoğrafı bir örgücünün atölyesinden olabilir (isteğe bağlı).
// Üye silinirse fotoğraf kalır, sadece bağlantısı boşalır (SET NULL).
Kullanici.hasMany(Galeri, { onDelete: "SET NULL" });
Galeri.belongsTo(Kullanici);

// İşlem kaydı: kaydı kimin yaptığı. Üye silinse de kayıt kalır (SET NULL).
Kullanici.hasMany(Kayit, { onDelete: "SET NULL" });
Kayit.belongsTo(Kullanici);

// Mağaza başvuruları: her başvuru bir üyeye ait. Üye silinirse başvuruları da silinir.
Kullanici.hasMany(Basvuru, { onDelete: "CASCADE" });
Basvuru.belongsTo(Kullanici);

// Mesajlar: her mesaj bir siparişe ve onu yazan kullanıcıya bağlı.
// Yazan da Kullanici tablosunda olduğu için "gonderen" adını veriyoruz (siparişteki alici/satici gibi).
Siparis.hasMany(Mesaj, { onDelete: "CASCADE" });
Mesaj.belongsTo(Siparis);
Kullanici.hasMany(Mesaj, { foreignKey: "gonderenId", onDelete: "CASCADE" });
Mesaj.belongsTo(Kullanici, { as: "gonderen", foreignKey: "gonderenId" });

// ---------- Sayfa bulunamadı (404) ----------
// Hiçbir route'a uymayan istek buraya düşer
function sayfaYok(req, res) {
  res.status(404).render("hata", { baslik: "Sayfa bulunamadı", aciklama: "Aradığınız sayfa yok ya da kaldırılmış." });
}
app.use(sayfaYok);

// ---------- Hata yakalama (dersteki gibi bütün hatalar buraya düşer) ----------
// 4 parametreli middleware: Express bunun hata yakalayıcı olduğunu parametre sayısından anlar
function hataYakala(hata, req, res, next) {
  // Hata sayfasındaki formlar (arama, çıkış) için CSRF anahtarı. csurf'e gelmeden olan hatada req.csrfToken yok.
  if (req.csrfToken) {
    res.locals.csrfToken = req.csrfToken();
  } else {
    res.locals.csrfToken = "";
  }

  if (hata.code === "EBADCSRFTOKEN") { // csurf'ün hatası: form anahtarı yok ya da yanlış
    return res.status(403).render("hata", { baslik: "Güvenlik hatası", aciklama: "Form doğrulanamadı (CSRF). Sayfayı yenileyip tekrar deneyin." });
  }
  if (hata.code === "LIMIT_FILE_SIZE") { // multer'ın hatası: resim 5 MB'tan büyük
    // Formun olduğu sayfaya geri dön (adresin ?_csrf=... kısmını at), mesajı orada göster
    req.session.mesaj = { tur: "hata", metin: "Resim en fazla 5 MB olabilir. Daha küçük bir resim seçin." };
    return res.redirect(req.originalUrl.split("?")[0]);
  }
  if (hata.type === "entity.too.large") { // body-parser: gönderilen form çok büyük
    return res.status(413).render("hata", { baslik: "Gönderilen metin çok uzun", aciklama: "Formdaki yazıyı kısaltıp tekrar deneyin." });
  }
  if (hata.name === "SequelizeUniqueConstraintError") {   // aynı form aynı anda iki kez gönderildi, ilki kaydedildi
    return res.status(409).render("hata", { baslik: "Bu kayıt zaten var", aciklama: "Aynı form iki kez gönderilmiş olabilir. Önceki sayfaya dönüp kontrol edin." });
  }
  // Bozuk istek (kırık adres, bozuk JSON, beklenmeyen dosya alanı): hata bizde değil istekte, 500 yerine 400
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

// ---------- Veritabanını hazırla ve sunucuyu başlat ----------
let PORT = process.env.PORT;   // test için: PORT=3104 npm start
if (!PORT) {
  PORT = 3000;
}

async function baslat() {
  await db.sync();     // tablolar yoksa oluştur (derste: db.sync({ alter: true }))
  await dummydata();   // tablolar boşsa örnek verileri ekle
  app.listen(PORT, function () {
    console.log("İlmek çalışıyor: http://localhost:" + PORT);
  });
}
baslat();
