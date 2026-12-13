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
  if (typeof deger !== "string") return "";
  return deger.replace(/\0/g, "").trim();
}

// Sadece rakamlardan oluşuyorsa sayıya çevirir, değilse NaN ("12.5", "1e3", "abc" -> NaN)
function tamSayi(deger) {
  const metin = yazi(deger);
  if (!/^\d+$/.test(metin)) return NaN;
  const sayi = parseInt(metin);
  return Number.isSafeInteger(sayi) ? sayi : NaN;   // 300 haneli sayı Infinity olur, SQL hata verir
}

// Basit e-posta kontrolü: boşluksuz, bir @ ve @'den sonra noktalı bir alan adı
function epostaMi(eposta) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta);
}

// Arama için: Türkçe kurallarla küçültür, Türkçe harfleri sadeleştirir. "ÇORAP", "çorap", "corap" -> "corap"
const SADE = { "ç": "c", "ğ": "g", "ı": "i", "ö": "o", "ş": "s", "ü": "u" };
function aramaMetni(metin) {
  return (metin || "").toLocaleLowerCase("tr").replace(/[çğıöşü]/g, (harf) => SADE[harf]);
}

module.exports = { yazi, tamSayi, epostaMi, aramaMetni };
