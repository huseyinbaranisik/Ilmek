const express = require("express");
const router = express.Router();
const sepetController = require("../controller/sepet");

router.get("/sepet", sepetController.sepet);
router.get("/api/sepet", sepetController.sepetBilgisi);
router.get("/odeme", sepetController.odemeSayfasi);
router.post("/odeme", sepetController.odemeYap);
router.get("/siparis/:siparisNo", sepetController.siparisDetay);
router.get("/siparis-sorgula", sepetController.siparisSorgula);

module.exports = router;
