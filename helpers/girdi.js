// ============================================================
//  helpers/girdi.js - Formdan ve adresten gelen değerleri güvenle okumak
//
//  Express, aynı ad iki kez gönderilirse (?q=a&q=b) ya da köşeli parantez kullanılırsa
//  (kullaniciAdi[]=x) değeri metin değil DİZİ ya da NESNE olarak verir. O zaman
//  "abc".trim() gibi metin fonksiyonları hata verir ve sayfa 500 olur.
//  Bu yüzden req.body ve req.query'den gelen her metni yazi() ile okuyoruz.
// ============================================================

// Metinse kendisini (baştaki/sondaki boşluklar silinmiş), değilse boş metin döndürür.
// Görünmeyen \0 karakteri de silinir: SQLite sorgusunda hata verir.
function yazi(deger) {
  if (typeof deger !== "string") {
    return "";
  }
  const temiz = deger.replaceAll("\0", "");
  return temiz.trim();
}

// Sadece rakamlardan oluşuyorsa sayıya çevirir, değilse NaN ("12.5", "1e3", "abc" -> NaN)
function tamSayi(deger) {
  const metin = yazi(deger);

  if (!sadeceRakamMi(metin)) {   // aşağıdaki fonksiyon
    return NaN;
  }

  const sayi = parseInt(metin);
  // 300 haneli bir sayı JavaScript'te Infinity olur, SQL sorgusu hata verir
  if (!Number.isSafeInteger(sayi)) {
    return NaN;
  }
  return sayi;
}

// Metin sadece rakamlardan (0-9) mı oluşuyor? Boş metin için false.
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

// Cep telefonu: "5xxxxxxxxx" (10 hane) ya da başında 0 ile "05xxxxxxxxx" (11 hane)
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

// Bütün boşlukları siler: "0532 123 45 67" -> "05321234567"   (/\s/g = her boşluk karakteri)
function boslukSil(metin) {
  return metin.replace(/\s/g, "");
}

// Kullanıcı adı kuralı: enKisa-enUzun karakter, sadece İngilizce harf, rakam ve "_"
// Örnek: kullaniciAdiMi("ayse_42", 3, 20) -> true,  kullaniciAdiMi("ayşe", 3, 20) -> false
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

// Basit e-posta kontrolü: boşluksuz, tek bir @, @'den önce bir şey, @'den sonra noktalı bir alan adı
function epostaMi(eposta) {
  // /\s/ : herhangi bir boşluk karakteri (boşluk, tab, satır sonu)
  const boslukVar = /\s/.test(eposta);
  if (boslukVar) {
    return false;
  }

  const parcalar = eposta.split("@");
  if (parcalar.length !== 2) {       // hiç @ yok ya da birden fazla @ var
    return false;
  }

  const kullaniciKismi = parcalar[0];  // "ayse"
  const alanAdi = parcalar[1];         // "site.com"
  if (kullaniciKismi === "") {
    return false;
  }

  // Alan adında, ilk ve son karakter olmayan bir nokta olmalı: "site.com" olur, ".com" ve "site." olmaz
  const ortasi = alanAdi.slice(1, -1);
  return ortasi.includes(".");
}

// Arama için: Türkçe kurallarla küçültür, Türkçe harfleri sadeleştirir. "ÇORAP", "çorap", "corap" -> "corap"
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
      sonuc = sonuc + SADE[harf];   // "ç" -> "c"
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
