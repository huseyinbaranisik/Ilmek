const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Basvuru = db.define("basvuru", {
  magazaAdi: { type: DataTypes.STRING(60), allowNull: false },
  sehir:     { type: DataTypes.STRING(40) },
  hakkinda:  { type: DataTypes.TEXT, allowNull: false },
  durum:     { type: DataTypes.STRING(20), allowNull: false, defaultValue: "bekliyor" },
  cevap:     { type: DataTypes.STRING(300) },
}, { timestamps: true, name: { singular: "basvuru", plural: "basvurular" } });

Basvuru.DURUMLAR = {
  bekliyor:   { ad: "Onay bekliyor", renk: "sari" },
  onaylandi:  { ad: "Onaylandı",     renk: "yesil" },
  reddedildi: { ad: "Reddedildi",    renk: "kirmizi" },
};

module.exports = Basvuru;
