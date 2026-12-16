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

// Bu adresten bu ada yapılan denemelerin anahtarı: "127.0.0.1|ayse"
function adresAnahtari(req, kullaniciAdi) {
  return req.ip + "|" + kullaniciAdi.toLowerCase();
}

// Bütün adreslerden bu ada yapılan denemelerin anahtarı: "*|ayse"
function toplamAnahtari(kullaniciAdi) {
  return "*|" + kullaniciAdi.toLowerCase();
}

// Süresi geçmiş kayıtları sil (hafıza sınırsız büyümesin: olmayan her ad için bir kayıt açılıyor)
function temizle() {
  const simdi = Date.now();
  for (const anahtar in denemeler) {
    const kayit = denemeler[anahtar];
    const kilitBitti = kayit.kilitBitis < simdi;
    const pencereGecti = kayit.ilk < simdi - BEKLEME;
    if (kilitBitti && pencereGecti) {
      delete denemeler[anahtar];
    }
  }
}

// Kilitliyse kalan dakikayı, kilitli değilse 0 döndürür
function kalanDakika(req, kullaniciAdi) {
  temizle();

  const adresKaydi = denemeler[adresAnahtari(req, kullaniciAdi)];
  const toplamKaydi = denemeler[toplamAnahtari(kullaniciAdi)];

  // İki kilitten hangisi daha geç bitiyorsa onu al
  let enGecBitis = 0;
  if (adresKaydi && adresKaydi.kilitBitis > enGecBitis) {
    enGecBitis = adresKaydi.kilitBitis;
  }
  if (toplamKaydi && toplamKaydi.kilitBitis > enGecBitis) {
    enGecBitis = toplamKaydi.kilitBitis;
  }

  const kalanMilisaniye = enGecBitis - Date.now();
  if (kalanMilisaniye <= 0) {
    return 0;
  }
  return Math.ceil(kalanMilisaniye / 60000);   // yukarı yuvarla: 30 saniye kaldıysa "1 dakika"
}

// Bir anahtarın sayacını bir artırır. 10 dakikadan eski denemeler sayılmaz: sayaç baştan başlar.
function sayaciArttir(anahtar, simdi) {
  const kayit = denemeler[anahtar];
  const eskiMi = kayit && kayit.ilk < simdi - BEKLEME;
  if (!kayit || eskiMi) {
    denemeler[anahtar] = { sayi: 0, ilk: simdi, kilitBitis: 0 };
  }
  denemeler[anahtar].sayi = denemeler[anahtar].sayi + 1;
}

// Yanlış denemeyi sayar, bu adres için kalan hakkı döndürür (0 ise artık kilitli)
function hataliDeneme(req, kullaniciAdi) {
  const adresle = adresAnahtari(req, kullaniciAdi);
  const toplam = toplamAnahtari(kullaniciAdi);
  const simdi = Date.now();

  sayaciArttir(adresle, simdi);
  sayaciArttir(toplam, simdi);

  const adresKaydi = denemeler[adresle];
  const toplamKaydi = denemeler[toplam];

  if (adresKaydi.sayi >= HAK) {
    adresKaydi.kilitBitis = simdi + BEKLEME;
  }
  if (toplamKaydi.sayi >= TOPLAM_HAK) {
    toplamKaydi.kilitBitis = simdi + BEKLEME;
  }

  // Toplam sayaç kilitliyse hiç hak kalmadı
  if (toplamKaydi.kilitBitis > simdi) {
    return 0;
  }

  const kalanHak = HAK - adresKaydi.sayi;
  if (kalanHak < 0) {
    return 0;
  }
  return kalanHak;
}

// Doğru girişte (ya da şifre yenilenince) bu adın sayaçlarını sil
function sayaciSifirla(req, kullaniciAdi) {
  const ad = kullaniciAdi.toLowerCase();
  for (const anahtar in denemeler) {
    if (anahtar.endsWith("|" + ad)) {
      delete denemeler[anahtar];
    }
  }
}

module.exports = {
  kalanDakika: kalanDakika,
  hataliDeneme: hataliDeneme,
  sayaciSifirla: sayaciSifirla,
  HAK: HAK,
};
