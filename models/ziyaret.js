// Ziyaretçi sayacı için "bu adres bugün sayıldı mı?" kaydı.
// Eskiden sayaç oturuma bakıyordu: çıkış yapınca oturum silindiği için aynı kişi gir-çık yaparak
// sayacı artırabiliyordu. Şimdi aynı IP adresi günde bir kez sayılıyor (middleware/locals.js).
// Gizlilik: IP adresinin kendisi değil, gizli anahtarla karıştırılmış SHA-256 özeti (iz) saklanır.
const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Ziyaret = db.define("ziyaret", {
  iz:  { type: DataTypes.STRING(64), allowNull: false },   // IP adresinin özeti
  gun: { type: DataTypes.DATEONLY, allowNull: false },     // "2026-12-11"
}, {
  timestamps: false,
  name: { singular: "ziyaret", plural: "ziyaretler" },
  indexes: [{ unique: true, fields: ["iz", "gun"] }],      // aynı adres aynı gün iki kez yazılamaz
});

module.exports = Ziyaret;
