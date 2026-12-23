const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Mesaj = db.define("mesaj", {
  metin:   { type: DataTypes.TEXT, allowNull: false },
  okundu:  { type: DataTypes.BOOLEAN, defaultValue: false },
}, { timestamps: true, name: { singular: "mesaj", plural: "mesajlar" } });

module.exports = Mesaj;
