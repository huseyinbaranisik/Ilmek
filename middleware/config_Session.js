// ============================================================
//  middleware/config_Session.js - Oturum ayarları (dersteki dosyayla aynı mantık)
//  Oturumlar veritabanında saklanır (connect-session-sequelize),
//  böylece sunucu yeniden başlasa da kullanıcıların girişi düşmez.
// ============================================================
const session = require("express-session");
const SequelizeStore = require("connect-session-sequelize")(session.Store);
const db = require("../data/db");

const configSession = session({
  // Oturum çerezini imzalamak için gizli anahtar. Gerçek sunucuda OTURUM_ANAHTARI ortam değişkeniyle verilir,
  // kodun içinde yazanı sadece yerelde deneme için.
  secret: process.env.OTURUM_ANAHTARI || "7f3c2a9e-4b1d-4e8a-9c6f-ilmek-oturum",
  resave: false,             // sadece oturum değiştiğinde kaydet
  saveUninitialized: false,  // boş oturumları kaydetme
  cookie: {
    maxAge: 1000 * 60 * 60 * 24, // 24 saat sonra çerez silinsin
    httpOnly: true,              // sayfadaki JavaScript çerezi okuyamaz (XSS olsa bile oturum çalınamaz)
    sameSite: "lax",             // başka sitelerden gelen POST isteklerinde çerez gönderilmez (CSRF'e ek kat)
  },
  store: new SequelizeStore({ db: db }), // oturumları "Sessions" tablosunda tut
});

module.exports = configSession;
