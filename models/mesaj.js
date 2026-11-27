// Alıcı ile satıcı arasındaki mesajlar. Her mesaj bir sipariş satırına bağlıdır:
// "Bereyi mavi yapabilir misiniz?" gibi yazışmalar o siparişin altında görünür.
// Sadece o siparişin alıcısı ve satıcısı yazıp okuyabilir (controller/hesap.js).
const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Mesaj = db.define("mesaj", {
  metin:   { type: DataTypes.TEXT, allowNull: false },
  okundu:  { type: DataTypes.BOOLEAN, defaultValue: false },   // karşı taraf okuyunca true olur
}, { timestamps: true, name: { singular: "mesaj", plural: "mesajlar" } });

module.exports = Mesaj;
