const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Kategori = db.define("kategori", {
  ad:   { type: DataTypes.STRING(50), allowNull: false },
  slug: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  ikon: { type: DataTypes.STRING(40), defaultValue: "bag-heart" },
}, { timestamps: false, name: { singular: "kategori", plural: "kategoriler" } });

module.exports = Kategori;
