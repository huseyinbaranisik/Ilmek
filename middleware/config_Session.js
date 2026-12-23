const session = require("express-session");
const SequelizeStore = require("connect-session-sequelize")(session.Store);
const db = require("../data/db");

const configSession = session({
  secret: process.env.OTURUM_ANAHTARI || "7f3c2a9e-4b1d-4e8a-9c6f-ilmek-oturum",
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24,
    httpOnly: true,
    sameSite: "lax",
  },
  store: new SequelizeStore({ db: db }),
});

module.exports = configSession;
