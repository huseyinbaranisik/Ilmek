// ============================================================
//  helpers/canli.js - Online kullanıcı sayısı
//
//  Veritabanına yazmıyoruz, sunucunun hafızasında (RAM) tutuyoruz.
//  sonGorulme = { kisiAnahtari: en son görüldüğü zaman }
//
//  Kim sayılır: sayfası açık olan tarayıcılar. Sayfa açılınca ve açık kaldıkça 15 saniyede bir
//  public/js/site.js /api/nabiz adresine haber verir (CSRF anahtarıyla). Botlar, çerezsiz
//  istekler ve JavaScript çalıştırmayan programlar bu yüzden sayılmaz.
//
//  Anahtar oturum numarası değil, KİŞİ:
//    giriş yapmış üye -> "uye-5"   (aynı hesap iki sekmede/iki tarayıcıda da 1 kişi)
//    misafir          -> "misafir-<oturum numarası>"
//  Eskiden oturum numarası kullanılıyordu: giriş ve çıkışta oturum numarası değiştiği için
//  eski numara 60 saniye daha listede kalıyor, aynı kişi 2-3 kez sayılıyordu.
// ============================================================
const sonGorulme = {};

function anahtar(req) {
  if (req.session && req.session.isAuth && req.session.kullanici) return "uye-" + req.session.kullanici.id;
  return "misafir-" + req.sessionID;
}

// "Bu kişi şu an burada"
function buradayim(req) {
  sonGorulme[anahtar(req)] = Date.now();
}

// Giriş ve çıkışta: eski kimliğiyle (misafir ya da üye) listede kalmasın
function ayril(req) {
  delete sonGorulme[anahtar(req)];
}

// Son 60 saniyede görülenler "çevrimiçi" sayılır, eskiler silinir
function onlineSayisi() {
  const sinir = Date.now() - 60 * 1000;
  let sayi = 0;
  for (const kisi in sonGorulme) {
    if (sonGorulme[kisi] < sinir) {
      delete sonGorulme[kisi];
    } else {
      sayi++;
    }
  }
  return sayi;
}

module.exports = {
  buradayim: buradayim,
  ayril: ayril,
  onlineSayisi: onlineSayisi,
};
