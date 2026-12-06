// ============================================================
//  helpers/giris-siniri.js - Giriş deneme sınırı (kaba kuvvet / brute force saldırısına karşı)
//
//  İki sayaç var:
//   1) Aynı adresten (IP) aynı kullanıcı adına 5 yanlış şifre -> o ad o adresten 10 dakika kilitlenir.
//   2) Hangi adresten gelirse gelsin aynı kullanıcı adına toplam 15 yanlış şifre -> 10 dakika kilit.
//      (Saldırgan adres değiştirerek sınırsız deneme yapamasın.)
//  Kilitliyken doğru şifre bile kabul edilmez. Doğru girişte sayaçlar sıfırlanır.
//  Online sayısında olduğu gibi (helpers/canli.js) veritabanına değil sunucunun hafızasına yazıyoruz.
//  denemeler = { "ip|ayse": { sayi: 3, ilk: zaman, kilitBitis: 0 }, "*|ayse": { ... } }
// ============================================================
const HAK = 5;                        // aynı adresten kaç yanlış denemeye izin var
const TOPLAM_HAK = 15;                // bütün adreslerden toplam
const BEKLEME = 10 * 60 * 1000;       // kilit süresi ve sayma penceresi: 10 dakika (milisaniye)
const denemeler = {};

function anahtarlar(req, kullaniciAdi) {
  const ad = kullaniciAdi.toLowerCase();
  return [req.ip + "|" + ad, "*|" + ad];
}

// Süresi geçmiş kayıtları sil (hafıza sınırsız büyümesin: olmayan her ad için bir kayıt açılıyor)
function temizle() {
  const simdi = Date.now();
  for (const k in denemeler) {
    const d = denemeler[k];
    if (d.kilitBitis < simdi && d.ilk < simdi - BEKLEME) delete denemeler[k];
  }
}

// Kilitliyse kalan dakikayı, kilitli değilse 0 döndürür
function kalanDakika(req, kullaniciAdi) {
  temizle();
  let enGec = 0;
  for (const k of anahtarlar(req, kullaniciAdi)) {
    const d = denemeler[k];
    if (d && d.kilitBitis > enGec) enGec = d.kilitBitis;
  }
  const kalan = enGec - Date.now();
  return kalan > 0 ? Math.ceil(kalan / 60000) : 0;
}

// Yanlış denemeyi sayar, bu adres için kalan hakkı döndürür (0 ise artık kilitli)
function hataliDeneme(req, kullaniciAdi) {
  const [adresle, toplam] = anahtarlar(req, kullaniciAdi);
  const simdi = Date.now();
  for (const k of [adresle, toplam]) {
    // 10 dakikadan eski denemeler sayılmaz: sayaç baştan başlar
    if (!denemeler[k] || denemeler[k].ilk < simdi - BEKLEME) denemeler[k] = { sayi: 0, ilk: simdi, kilitBitis: 0 };
    denemeler[k].sayi++;
  }
  if (denemeler[adresle].sayi >= HAK) denemeler[adresle].kilitBitis = simdi + BEKLEME;
  if (denemeler[toplam].sayi >= TOPLAM_HAK) denemeler[toplam].kilitBitis = simdi + BEKLEME;
  if (denemeler[toplam].kilitBitis > simdi) return 0;
  return Math.max(HAK - denemeler[adresle].sayi, 0);
}

// Doğru girişte (ya da şifre yenilenince) bu adın sayaçlarını sil
function sayaciSifirla(req, kullaniciAdi) {
  const ad = kullaniciAdi.toLowerCase();
  for (const k in denemeler) if (k.endsWith("|" + ad)) delete denemeler[k];
}

module.exports = { kalanDakika, hataliDeneme, sayaciSifirla, HAK };
