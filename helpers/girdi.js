function yazi(deger) {
  if (typeof deger !== "string") {
    return "";
  }
  const temiz = deger.replaceAll("\0", "");
  return temiz.trim();
}

function tamSayi(deger) {
  const metin = yazi(deger);

  if (!sadeceRakamMi(metin)) {
    return NaN;
  }

  const sayi = parseInt(metin);
  if (!Number.isSafeInteger(sayi)) {
    return NaN;
  }
  return sayi;
}

function sadeceRakamMi(metin) {
  if (metin.length === 0) {
    return false;
  }
  for (const harf of metin) {
    if (harf < "0" || harf > "9") {
      return false;
    }
  }
  return true;
}

function telefonMu(telefon) {
  if (!sadeceRakamMi(telefon)) {
    return false;
  }
  if (telefon.length === 10 && telefon[0] === "5") {
    return true;
  }
  if (telefon.length === 11 && telefon[0] === "0" && telefon[1] === "5") {
    return true;
  }
  return false;
}

function boslukSil(metin) {
  return metin.replace(/\s/g, "");
}

function kullaniciAdiMi(ad, enKisa, enUzun) {
  if (ad.length < enKisa || ad.length > enUzun) {
    return false;
  }
  for (const harf of ad) {
    const kucukHarf = harf >= "a" && harf <= "z";
    const buyukHarf = harf >= "A" && harf <= "Z";
    const rakam = harf >= "0" && harf <= "9";
    if (!kucukHarf && !buyukHarf && !rakam && harf !== "_") {
      return false;
    }
  }
  return true;
}

function epostaMi(eposta) {
  const boslukVar = /\s/.test(eposta);
  if (boslukVar) {
    return false;
  }

  const parcalar = eposta.split("@");
  if (parcalar.length !== 2) {
    return false;
  }

  const kullaniciKismi = parcalar[0];
  const alanAdi = parcalar[1];
  if (kullaniciKismi === "") {
    return false;
  }

  const ortasi = alanAdi.slice(1, -1);
  return ortasi.includes(".");
}

const SADE = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" };

function aramaMetni(metin) {
  if (!metin) {
    metin = "";
  }
  const kucuk = metin.toLocaleLowerCase("tr");

  let sonuc = "";
  for (let i = 0; i < kucuk.length; i++) {
    const harf = kucuk[i];
    if (SADE[harf] !== undefined) {
      sonuc = sonuc + SADE[harf];
    } else {
      sonuc = sonuc + harf;
    }
  }
  return sonuc;
}

module.exports = {
  yazi: yazi,
  tamSayi: tamSayi,
  sadeceRakamMi: sadeceRakamMi,
  telefonMu: telefonMu,
  boslukSil: boslukSil,
  kullaniciAdiMi: kullaniciAdiMi,
  epostaMi: epostaMi,
  aramaMetni: aramaMetni,
};
