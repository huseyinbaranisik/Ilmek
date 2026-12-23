const express = require("express");
const router = express.Router();
const authController = require("../controller/auth");

router.get("/giris", authController.getGiris);
router.post("/giris", authController.postGiris);
router.get("/kayit", authController.getKayit);
router.post("/kayit", authController.postKayit);
router.post("/cikis", authController.cikis);

router.get("/sifremi-unuttum", authController.getSifremiUnuttum);
router.post("/sifremi-unuttum", authController.postSifremiUnuttum);
router.get("/sifre-yenile/:kod", authController.getSifreYenile);
router.post("/sifre-yenile/:kod", authController.postSifreYenile);

module.exports = router;
