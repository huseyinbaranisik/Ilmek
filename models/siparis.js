const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Siparis = db.define("siparis", {
  siparisNo: { type: DataTypes.STRING(30), allowNull: false },
  adet:      { type: DataTypes.INTEGER, allowNull: false },
  toplam:    { type: DataTypes.INTEGER, allowNull: false },
  durum:     { type: DataTypes.STRING(20), allowNull: false, defaultValue: "hazirlaniyor" },

  adSoyad: { type: DataTypes.STRING(80), allowNull: false },
  telefon: { type: DataTypes.STRING(20), allowNull: false },
  eposta:  { type: DataTypes.STRING(100), allowNull: false },
  adres:   { type: DataTypes.TEXT, allowNull: false },
  aliciNotu: { type: DataTypes.TEXT },

  kartSon4: { type: DataTypes.STRING(4), allowNull: false },
}, { timestamps: true, name: { singular: "siparis", plural: "siparisler" } });

Siparis.DURUMLAR = {
  hazirlaniyor: { ad: "Hazırlanıyor", renk: "sari" },
  kargoda:      { ad: "Kargoda",      renk: "mavi" },
  teslim:       { ad: "Teslim edildi", renk: "yesil" },
};

module.exports = Siparis;
