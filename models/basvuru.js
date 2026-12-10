// Mağaza başvuruları. Üye artık mağaza adını kendisi yazıp satıcı olamaz:
// başvuru formunu doldurur, admin onaylayınca mağaza bilgileri Kullanici tablosuna kopyalanır.
// Bir üyenin birden fazla başvurusu olabilir (reddedilen tekrar başvurabilir), ama aynı anda tek "bekliyor".
const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Basvuru = db.define("basvuru", {
  magazaAdi: { type: DataTypes.STRING(60), allowNull: false },
  sehir:     { type: DataTypes.STRING(40) },
  hakkinda:  { type: DataTypes.TEXT, allowNull: false },          // ne örüyor, neden satmak istiyor
  durum:     { type: DataTypes.STRING(20), allowNull: false, defaultValue: "bekliyor" },  // bekliyor | onaylandi | reddedildi
  cevap:     { type: DataTypes.STRING(300) },                     // admin reddederken nedenini yazar
}, { timestamps: true, name: { singular: "basvuru", plural: "basvurular" } });

// Sayfada görünen adlar ve rozet renkleri
Basvuru.DURUMLAR = {
  bekliyor:   { ad: "Onay bekliyor", renk: "sari" },
  onaylandi:  { ad: "Onaylandı",     renk: "yesil" },
  reddedildi: { ad: "Reddedildi",    renk: "kirmizi" },
};

module.exports = Basvuru;
