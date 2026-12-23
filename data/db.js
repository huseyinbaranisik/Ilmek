const { Sequelize } = require("sequelize");
const path = require("path");

const db = new Sequelize({
  dialect: "sqlite",
  storage: path.join(__dirname, "../ilmek.db"),
  logging: false,
  define: { freezeTableName: true },
});

async function connect() {
  try {
    await db.authenticate();
    console.log("Veri tabanına bağlandı");
  } catch (error) {
    console.error("Veri tabanına bağlanılamadı:", error);
  }
}
connect();

module.exports = db;
