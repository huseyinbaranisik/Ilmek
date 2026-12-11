// İşlem kaydı (log): kim, ne zaman, hangi adresten, ne yaptı.
// Admin işlemleri (ürün onayı, silme...) ve girişler (başarılı, hatalı, kilitlenen) buraya yazılır.
// Admin panelinde /admin/kayitlar sayfasında görünür. Yazmak için helpers/kayit.js kullanılır.
const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Kayit = db.define("kayit", {
  islem:   { type: DataTypes.STRING(30), allowNull: false },   // aşağıdaki ISLEMLER'den biri
  ayrinti: { type: DataTypes.STRING(300) },                    // "Örgü Yastık Kılıfı onaylandı"
  ip:      { type: DataTypes.STRING(60) },                     // isteğin geldiği adres
}, { timestamps: true, updatedAt: false, name: { singular: "kayit", plural: "kayitlar" } });
// updatedAt: false -> kayıt bir kere yazılır, değişmez; sadece createdAt (zaman) tutulur

// İşlem kodlarının sayfada görünen adları ve rozet renkleri
Kayit.ISLEMLER = {
  "giris":          { ad: "Giriş",                renk: "yesil" },
  "giris-hatali":   { ad: "Hatalı giriş",         renk: "sari" },
  "giris-kilit":    { ad: "Giriş kilitlendi",     renk: "kirmizi" },
  "sifre-istek":    { ad: "Şifre sıfırlama isteği", renk: "mavi" },
  "sifre-yenilendi": { ad: "Şifre yenilendi",     renk: "mavi" },
  "urun-onay":      { ad: "Ürün onayı",           renk: "yesil" },
  "urun-sil":       { ad: "Ürün silme",           renk: "kirmizi" },
  "kategori-ekle":  { ad: "Kategori ekleme",      renk: "yesil" },
  "kategori-sil":   { ad: "Kategori silme",       renk: "kirmizi" },
  "duyuru-ekle":    { ad: "Duyuru ekleme",        renk: "yesil" },
  "duyuru-sil":     { ad: "Duyuru silme",         renk: "kirmizi" },
  "soru-cevap":     { ad: "S.S.S. cevabı",        renk: "yesil" },
  "soru-sil":       { ad: "S.S.S. silme",         renk: "kirmizi" },
  "galeri-ekle":    { ad: "Galeriye ekleme",      renk: "yesil" },
  "galeri-sil":     { ad: "Galeriden silme",      renk: "kirmizi" },
  "magaza-basvuru": { ad: "Mağaza başvurusu",     renk: "mavi" },
  "magaza-onay":    { ad: "Mağaza onayı",         renk: "yesil" },
  "magaza-red":     { ad: "Mağaza reddi",         renk: "kirmizi" },
  "magaza-kapat":   { ad: "Mağaza kapatma",       renk: "kirmizi" },
  "kullanici-ekle": { ad: "Kullanıcı ekleme",     renk: "yesil" },
  "yetki-degis":    { ad: "Yetki değişikliği",    renk: "mavi" },
};

module.exports = Kayit;
