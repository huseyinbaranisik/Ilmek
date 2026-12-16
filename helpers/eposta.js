// ============================================================
//  helpers/eposta.js - Sahte e-posta (ders projesi)
//
//  Ödeme gibi e-posta da sahte: gerçek bir e-posta servisi (nodemailer + SMTP) yerine
//  gönderilen e-postalar sunucu konsoluna yazılır ve hafızada tutulur.
//  Admin panelindeki "Deneme posta kutusu" (/admin/eposta) son 20 e-postayı gösterir,
//  böylece sunumda "şifremi unuttum" bağlantısı gösterilebilir.
//  Gerçek bir sitede bu sayfa olmaz; gonder() fonksiyonu e-postayı gerçekten gönderir.
// ============================================================
const gidenKutusu = [];   // en yeni en başta

function gonder(kime, konu, metin) {
  gidenKutusu.unshift({ kime: kime, konu: konu, metin: metin, zaman: new Date() });
  if (gidenKutusu.length > 20) gidenKutusu.pop();   // sadece son 20
  console.log("\n[E-POSTA] Kime: " + kime + "\n          Konu: " + konu + "\n" + metin + "\n");
}

module.exports = {
  gonder: gonder,
  gidenKutusu: gidenKutusu,
};
