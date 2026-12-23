const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Galeri = db.define("galeri", {
  resim:    { type: DataTypes.STRING, allowNull: false },
  aciklama: { type: DataTypes.STRING },
  album:    { type: DataTypes.STRING(30), allowNull: false, defaultValue: "Atölyeden" },
}, { timestamps: false });

Galeri.ALBUMLER = ["Örerken", "İplikler", "Atölyeden", "Desenler"];

module.exports = Galeri;
