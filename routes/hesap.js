const express = require("express");
const router = express.Router();
const hesapController = require("../controller/hesap");
const isAuth = require("../middleware/isAuth");
const resimYukle = require("../helpers/yukle");
const isSatici = require("../middleware/isSatici");

router.use(isAuth);

router.get("/magaza-basvuru", hesapController.magazaBasvuru);
router.post("/magaza-basvuru", hesapController.magazaBasvuruGonder);

router.get("/urunlerim", isSatici, hesapController.urunlerim);
router.get("/urun/yeni", isSatici, hesapController.urunFormu);
router.post("/urun/yeni", isSatici, resimYukle, hesapController.urunKaydet);
router.get("/urun/:id/duzenle", isSatici, hesapController.urunFormu);
router.post("/urun/:id/duzenle", isSatici, resimYukle, hesapController.urunKaydet);
router.post("/urun/:id/sil", isSatici, hesapController.urunSil);

router.get("/siparislerim", hesapController.siparislerim);
router.get("/gelen-siparisler", hesapController.gelenSiparisler);
router.post("/siparis/:id/durum", hesapController.siparisDurum);

router.get("/mesajlar", hesapController.mesajKutusu);
router.get("/siparis/:id/mesajlar", hesapController.mesajlar);
router.post("/siparis/:id/mesajlar", hesapController.mesajGonder);

router.post("/yorum/:urunId", hesapController.yorumKaydet);
router.post("/yorum/:id/sil", hesapController.yorumSil);

router.post("/favori/:urunId", hesapController.favori);
router.get("/favorilerim", hesapController.favorilerim);

router.get("/bilgilerim", hesapController.bilgilerim);
router.post("/bilgilerim", hesapController.bilgilerimKaydet);

module.exports = router;
