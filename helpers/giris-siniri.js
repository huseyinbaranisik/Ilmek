const HAK = 5;
const TOPLAM_HAK = 15;
const BEKLEME = 10 * 60 * 1000;
const denemeler = {};

function adresAnahtari(req, kullaniciAdi) {
  return req.ip + "|" + kullaniciAdi.toLowerCase();
}

function toplamAnahtari(kullaniciAdi) {
  return "*|" + kullaniciAdi.toLowerCase();
}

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

function kalanDakika(req, kullaniciAdi) {
  temizle();

  const adresKaydi = denemeler[adresAnahtari(req, kullaniciAdi)];
  const toplamKaydi = denemeler[toplamAnahtari(kullaniciAdi)];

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
  return Math.ceil(kalanMilisaniye / 60000);
}

function sayaciArttir(anahtar, simdi) {
  const kayit = denemeler[anahtar];
  const eskiMi = kayit && kayit.ilk < simdi - BEKLEME;
  if (!kayit || eskiMi) {
    denemeler[anahtar] = { sayi: 0, ilk: simdi, kilitBitis: 0 };
  }
  denemeler[anahtar].sayi = denemeler[anahtar].sayi + 1;
}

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

  if (toplamKaydi.kilitBitis > simdi) {
    return 0;
  }

  const kalanHak = HAK - adresKaydi.sayi;
  if (kalanHak < 0) {
    return 0;
  }
  return kalanHak;
}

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
