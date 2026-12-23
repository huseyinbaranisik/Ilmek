const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Urun = db.define("urun", {
  baslik:      { type: DataTypes.STRING(100), allowNull: false },
  slug:        { type: DataTypes.STRING(120), allowNull: false, unique: true },
  aciklama:    { type: DataTypes.TEXT },
  fiyat:       { type: DataTypes.INTEGER, allowNull: false },
  stok:        { type: DataTypes.INTEGER, defaultValue: 1 },
  iplik:       { type: DataTypes.STRING(30), allowNull: false, defaultValue: "Yün" },
  hazirlikGunu:{ type: DataTypes.INTEGER, defaultValue: 3 },
  resim:       { type: DataTypes.STRING, allowNull: false },
  onayli:      { type: DataTypes.BOOLEAN, defaultValue: false },
  goruntulenme:{ type: DataTypes.INTEGER, defaultValue: 0 },
  ortPuan:     { type: DataTypes.FLOAT, defaultValue: 0 },
  yorumSayisi: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { timestamps: true, name: { singular: "urun", plural: "urunler" } });

Urun.IPLIKLER = ["Yün", "Merinos", "Alpaka", "Moher", "Pamuk", "Bambu", "Akrilik"];

module.exports = Urun;
