// Giriş, kayıt, çıkış, şifremi unuttum
const express = require("express");
const router = express.Router();
const authController = require("../controller/auth");

router.get("/giris", authController.getGiris);
router.post("/giris", authController.postGiris);
router.get("/kayit", authController.getKayit);
router.post("/kayit", authController.postKayit);
router.post("/cikis", authController.cikis);

// Şifremi unuttum: önce bağlantı istenir, sonra bağlantıdaki kodla yeni şifre yazılır
router.get("/sifremi-unuttum", authController.getSifremiUnuttum);
router.post("/sifremi-unuttum", authController.postSifremiUnuttum);
router.get("/sifre-yenile/:kod", authController.getSifreYenile);     // /auth/sifre-yenile/3f9a...
router.post("/sifre-yenile/:kod", authController.postSifreYenile);

module.exports = router;
