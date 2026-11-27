// ============================================================
//  helpers/giris-siniri.js - Giriş deneme sınırı (kaba kuvvet / brute force saldırısına karşı)
//
//  Aynı adresten aynı kullanıcı adına 5 kez yanlış şifre girilirse o ad 10 dakika kilitlenir.
//  Kilitliyken doğru şifre bile kabul edilmez. Doğru girişte sayaç sıfırlanır.
//  Online sayısında olduğu gibi (helpers/canli.js) veritabanına değil sunucunun hafızasına yazıyoruz.
//  denemeler = { "ip|kullaniciadi": { sayi: 3, kilitBitis: 0 } }
// ============================================================
const HAK = 5;                        // kaç yanlış denemeye izin var
const BEKLEME = 10 * 60 * 1000;       // kilit süresi: 10 dakika (milisaniye)
const denemeler = {};

function anahtar(req, kullaniciAdi) {
  return req.ip + "|" + kullaniciAdi.toLowerCase();
}

// Kilitliyse kalan dakikayı, kilitli değilse 0 döndürür
function kalanDakika(req, kullaniciAdi) {
  const kayit = denemeler[anahtar(req, kullaniciAdi)];
  if (!kayit || !kayit.kilitBitis) return 0;
  const kalan = kayit.kilitBitis - Date.now();
  if (kalan <= 0) {
    delete denemeler[anahtar(req, kullaniciAdi)];   // süre doldu, kilidi kaldır
    return 0;
  }
  return Math.ceil(kalan / 60000);
}

// Yanlış denemeyi sayar, kalan hakkı döndürür (0 ise artık kilitli)
function hataliDeneme(req, kullaniciAdi) {
  const k = anahtar(req, kullaniciAdi);
  if (!denemeler[k]) denemeler[k] = { sayi: 0, kilitBitis: 0 };
  denemeler[k].sayi++;
  if (denemeler[k].sayi >= HAK) denemeler[k].kilitBitis = Date.now() + BEKLEME;
  return HAK - denemeler[k].sayi;
}

// Doğru girişte (ya da şifre yenilenince) sayacı sil
function sayaciSifirla(req, kullaniciAdi) {
  delete denemeler[anahtar(req, kullaniciAdi)];
}

module.exports = { kalanDakika, hataliDeneme, sayaciSifirla, HAK };
