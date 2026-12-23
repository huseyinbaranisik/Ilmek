const express = require("express");
const router = express.Router();
const controllerUser = require("../controller/user");

router.get("/", controllerUser.anaSayfa);
router.get("/urunler", controllerUser.urunler);
router.get("/kategori/:slug", controllerUser.urunler);
router.get("/urun/:slug", controllerUser.urun);
router.get("/magazalar", controllerUser.magazalar);
router.get("/magaza/:kullaniciAdi", controllerUser.magaza);
router.get("/galeri", controllerUser.galeri);
router.get("/duyurular", controllerUser.duyurular);
router.get("/duyuru/:slug", controllerUser.duyuru);
router.get("/sss", controllerUser.sss);
router.post("/sss", controllerUser.soruGonder);
router.get("/site-haritasi", controllerUser.siteHaritasi);
router.get("/sitemap.xml", controllerUser.sitemapXml);

router.post("/api/nabiz", controllerUser.nabiz);

module.exports = router;
