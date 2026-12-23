const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Kullanici = db.define("kullanici", {
  kullaniciAdi: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  sifre:        { type: DataTypes.STRING(200), allowNull: false },

  adSoyad: { type: DataTypes.STRING(80) },
  telefon: { type: DataTypes.STRING(20) },
  eposta:  { type: DataTypes.STRING(100) },
  adres:   { type: DataTypes.TEXT },

  magazaAdi: { type: DataTypes.STRING(60) },
  hakkinda:  { type: DataTypes.TEXT },
  sehir:     { type: DataTypes.STRING(40) },

  sifirlamaKodu:  { type: DataTypes.STRING(64) },
  sifirlamaBitis: { type: DataTypes.DATE },

  oturumSurumu: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { timestamps: true });

module.exports = Kullanici;
