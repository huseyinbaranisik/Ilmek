const { DataTypes } = require("sequelize");
const db = require("../data/db");

const Ziyaret = db.define("ziyaret", {
  iz:  { type: DataTypes.STRING(64), allowNull: false },
  gun: { type: DataTypes.DATEONLY, allowNull: false },
}, {
  timestamps: false,
  name: { singular: "ziyaret", plural: "ziyaretler" },
  indexes: [{ unique: true, fields: ["iz", "gun"] }],
});

module.exports = Ziyaret;
