// Üyelerin işlemleri. router.use(isAuth) sayesinde bu dosyadaki BÜTÜN adresler korunur:
// misafir buraya giremez, giriş sayfasına yönlenir.
const express = require("express");
const router = express.Router();
const hesapController = require("../controller/hesap");
const isAuth = require("../middleware/isAuth");
const resimYukle = require("../helpers/yukle");   // multer + içerik kontrolü
const isSatici = require("../middleware/isSatici"); // sadece admin onaylı mağazası olanlar

router.use(isAuth);

// Mağaza başvurusu: mağazası olmayan üye buradan ister, admin onaylar
router.get("/magaza-basvuru", hesapController.magazaBasvuru);
router.post("/magaza-basvuru", hesapController.magazaBasvuruGonder);

// Ürünlerim: ekle, düzenle, sil. Sadece mağazası olan (isSatici).
// isSatici resimYukle'den ÖNCE: mağazası olmayanın dosyası hiç kaydedilmez.
router.get("/urunlerim", isSatici, hesapController.urunlerim);
router.get("/urun/yeni", isSatici, hesapController.urunFormu);
router.post("/urun/yeni", isSatici, resimYukle, hesapController.urunKaydet);
router.get("/urun/:id/duzenle", isSatici, hesapController.urunFormu);
router.post("/urun/:id/duzenle", isSatici, resimYukle, hesapController.urunKaydet);
router.post("/urun/:id/sil", isSatici, hesapController.urunSil);

// Siparişler
router.get("/siparislerim", hesapController.siparislerim);         // alıcı olarak verdiklerim
router.get("/gelen-siparisler", hesapController.gelenSiparisler);  // satıcı olarak bana gelenler
router.post("/siparis/:id/durum", hesapController.siparisDurum);   // satıcı: kargoda, teslim

// Mesajlar: siparişin alıcısı ve satıcısı arasında
router.get("/mesajlar", hesapController.mesajKutusu);                   // bütün yazışmalarım
router.get("/siparis/:id/mesajlar", hesapController.mesajlar);         // bir siparişin yazışması
router.post("/siparis/:id/mesajlar", hesapController.mesajGonder);

// Yorum (sadece teslim alınan ürüne)
router.post("/yorum/:urunId", hesapController.yorumKaydet);
router.post("/yorum/:id/sil", hesapController.yorumSil);

// Favori
router.post("/favori/:urunId", hesapController.favori);
router.get("/favorilerim", hesapController.favorilerim);

// Hesap bilgilerim: adres, telefon (alışverişte tekrar sorulmaz) ve mağaza bilgileri
router.get("/bilgilerim", hesapController.bilgilerim);
router.post("/bilgilerim", hesapController.bilgilerimKaydet);

module.exports = router;
