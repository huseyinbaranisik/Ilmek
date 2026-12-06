// Kullanıcılar. Şifre bcrypt ile hash'lenmiş olarak saklanır, asla düz metin değil.
// Her üye hem alıcı hem satıcı olabilir.
const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Kullanici = db.define("kullanici", {
  kullaniciAdi: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  sifre:        { type: DataTypes.STRING(200), allowNull: false },

  // Teslimat bilgileri: üye bunları bir kere kaydeder, her alışverişte tekrar yazmaz
  adSoyad: { type: DataTypes.STRING(80) },
  telefon: { type: DataTypes.STRING(20) },
  eposta:  { type: DataTypes.STRING(100) },
  adres:   { type: DataTypes.TEXT },

  // Mağaza bilgileri (satıcı olarak, isteğe bağlı)
  magazaAdi: { type: DataTypes.STRING(60) },
  hakkinda:  { type: DataTypes.TEXT },
  sehir:     { type: DataTypes.STRING(40) },

  // Şifremi unuttum: bağlantıdaki kodun kendisi değil, SHA-256 özeti saklanır.
  // Veritabanı ele geçirilse bile bu özetten bağlantı üretilemez. 30 dakika geçerli, tek kullanımlık.
  sifirlamaKodu:  { type: DataTypes.STRING(64) },
  sifirlamaBitis: { type: DataTypes.DATE },

  // Oturum sürümü: şifre değişince 1 artar. Oturumda eski sürüm yazan girişler
  // (ör. şifresi çalınıp başka yerde açılmış oturumlar) middleware/locals.js'te kapatılır.
  oturumSurumu: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { timestamps: true }); // createdAt = üyelik tarihi

module.exports = Kullanici;
