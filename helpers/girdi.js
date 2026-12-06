// ============================================================
//  helpers/girdi.js - Formdan ve adresten gelen değerleri güvenle okumak
//
//  Express, aynı ad iki kez gönderilirse (?q=a&q=b) ya da köşeli parantez kullanılırsa
//  (kullaniciAdi[]=x) değeri metin değil DİZİ ya da NESNE olarak verir. O zaman
//  "abc".trim() gibi metin fonksiyonları hata verir ve sayfa 500 olur.
//  Bu yüzden req.body ve req.query'den gelen her metni yazi() ile okuyoruz.
// ============================================================

// Metinse kendisini (baştaki/sondaki boşluklar silinmiş), değilse boş metin döndürür
function yazi(deger) {
  if (typeof deger !== "string") return "";
  return deger.trim();
}

// Sadece rakamlardan oluşuyorsa sayıya çevirir, değilse NaN ("12.5", "1e3", "abc" -> NaN)
function tamSayi(deger) {
  const metin = yazi(deger);
  if (!/^\d+$/.test(metin)) return NaN;
  return parseInt(metin);
}

// Basit e-posta kontrolü: boşluksuz, bir @ ve @'den sonra noktalı bir alan adı
function epostaMi(eposta) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(eposta);
}

module.exports = { yazi, tamSayi, epostaMi };
