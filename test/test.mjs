// ============================================================
//  test/test.mjs - Uçtan uca test (misafir, üye, satıcı, admin akışları; sepet ve ödeme dahil)
//  Kullanım: 1) ilmek.db'yi silip sunucuyu başlat (npm start)  2) başka terminalde: npm test
//  Test "testuye" adında yeni bir üye oluşturduğu için her seferinde boş veritabanında çalıştırılmalı.
//  Node'un kendi fetch fonksiyonuyla siteyi gerçek bir kullanıcı gibi gezer, sonucu kontrol eder.
// ============================================================
const B = process.env.ADRES || 'http://localhost:3000';
let hataSayisi = 0;

// Kendi çerezini (oturumunu) tutan küçük bir tarayıcı
function istemci() {
  let cerez = '';
  async function istek(yol, opt = {}) {
    const r = await fetch(B + yol, { redirect: 'manual', ...opt, headers: { ...(opt.headers || {}), cookie: cerez } });
    const sc = r.headers.getSetCookie();
    if (sc.length) cerez = sc.map(c => c.split(';')[0]).join('; ');
    return { durum: r.status, yer: r.headers.get('location') || '', metin: await r.text() };
  }
  async function token(yol = '/') { return (await istek(yol)).metin.match(/name="csrf-token" content="([^"]+)"/)[1]; }
  async function form(yol, veri, tk) {
    return istek(yol, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: tk, ...veri }) });
  }
  async function json(yol, tk) { const r = await istek(yol, { method: 'POST', headers: { 'x-csrf-token': tk } }); return JSON.parse(r.metin); }
  async function giris(ad, sifre) { const tk = await token('/auth/giris'); return form('/auth/giris', { kullaniciAdi: ad, sifre }, tk); }
  return { istek, token, form, json, giris };
}
const sonuc = (ad, ok, ek = '') => { if (!ok) hataSayisi++; console.log((ok ? 'OK  ' : 'HATA') + ' ' + ad + ' ' + ek); };
const urunId = async (c, slug) => (await c.istek('/urun/' + slug)).metin.match(/data-urun="(\d+)"/)[1];
// 1x1 piksellik PNG resim (ürün resmi yükleme testi için)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');


// ---------- Çevrimiçi sayısı: oturum değil kişi sayılır ----------
// En başta: sonraki testlerin girişleri 60 saniye sonra listeden düşüp sayıyı değiştirmesin
const nabizAt = async (c) => (await c.json('/api/nabiz', await c.token())).online;
const misafir = istemci();
const o0 = await nabizAt(misafir);                     // misafir sayfayı açtı
await istemci().istek('/'); await istemci().istek('/urunler');
const o1 = await nabizAt(misafir);
sonuc('nabız göndermeyen istekler (bot, çerezsiz) çevrimiçi sayılmaz', o1 === o0, o0 + ' -> ' + o1);
await misafir.giris('elif', '123456');
const o2 = await nabizAt(misafir);
sonuc('giriş yapınca aynı kişi iki kez sayılmaz (misafir hali silinir)', o2 === o0, o0 + ' -> ' + o2);
const ikinciTarayici = istemci(); await ikinciTarayici.giris('elif', '123456');
const o3 = await nabizAt(ikinciTarayici);
sonuc('aynı hesap iki tarayıcıda 1 kişi', o3 === o2, o2 + ' -> ' + o3);
await misafir.form('/auth/cikis', {}, await misafir.token());
// Çıkış hesabı listeden siler; aynı hesap başka tarayıcıda açıksa bir sonraki nabızda (15 sn) geri gelir
sonuc('aynı hesabın diğer tarayıcısı nabızla tekrar sayılır', await nabizAt(ikinciTarayici) === o3);
const digerHesap = istemci(); await digerHesap.giris('mehmet', '123456');
const o4 = await nabizAt(digerHesap);
sonuc('başka hesap girince 1 artar', o4 === o3 + 1, o3 + ' -> ' + o4);


// ================= MİSAFİR =================
const m = istemci();
let tk = await m.token();
let r = await m.istek('/hesap/urunlerim');
sonuc('misafir hesap sayfasına giremez -> girişe', r.durum === 302 && r.yer.startsWith('/auth/giris'), r.yer);
r = await m.form('/sss', { soru: 'Yanlış anahtarla soru' }, 'yanlis');
sonuc('yanlış CSRF -> 403', r.durum === 403);
r = await m.istek('/sss', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'soru=anahtarsiz+soru' });
sonuc('CSRF yok -> 403', r.durum === 403);
sonuc('onaysız ürün misafire görünmez (404)', (await m.istek('/urun/orgu-yastik-kilifi')).durum === 404);
let sayfa = (await m.istek('/kategori/bere-ve-sapka')).metin;
sonuc('kategori sayfası (slug, & -> ve)', sayfa.includes('/urun/el-orgusu-bere') && !sayfa.includes('/urun/bebek-patigi'));
// Sayfadaki kartların fiyatlarını sırayla al ("1.250 ₺" -> 1250)
const fiyatlar = (html) => [...html.matchAll(/class="fiyat">([\d.]+) ₺/g)].map(x => Number(x[1].replace(/\./g, '')));
sayfa = (await m.istek('/urunler?sirala=ucuz')).metin;
let f = fiyatlar(sayfa);
sonuc('sıralama: en ucuz önce', f.length > 0 && f.every((x, i) => i === 0 || f[i - 1] <= x), f.slice(0, 5).join(','));
sayfa = (await m.istek('/urunler?min=1000')).metin;
f = fiyatlar(sayfa);
sonuc('fiyat filtresi (en az 1000)', f.length > 0 && f.every(x => x >= 1000) && !sayfa.includes('/urun/bebek-patigi'));
// Sayfalama: 24'er ürün, 2. sayfa farklı ürünler, son sayfadan sonrası boş
const kartlar = (html) => [...html.matchAll(/<a href="(\/urun\/[^"]+)" class="urun-ad"/g)].map(x => x[1]);
const s1 = kartlar((await m.istek('/urunler')).metin);
sayfa = (await m.istek('/urunler?sayfa=2')).metin;
const s2 = kartlar(sayfa);
sonuc('sayfalama: sayfa başına 24 ürün, 2. sayfa farklı', s1.length === 24 && s2.length === 24 && !s2.some(x => s1.includes(x)) && sayfa.includes('class="sayfalama"'));
sonuc('sayfalama: olmayan sayfa boş liste', kartlar((await m.istek('/urunler?sayfa=99')).metin).length === 0);
// Her kategoride en az 20 ürün var (toplam yazısından okunur)
let azKategori = [];
for (const k of ['bere-ve-sapka', 'atki-ve-sal', 'kazak-ve-hirka', 'bebek-orguleri', 'amigurumi', 'ev-ve-dekor', 'corap-ve-eldiven', 'canta-ve-aksesuar']) {
  const adet = Number(((await m.istek('/kategori/' + k)).metin.match(/(\d+) el örgüsü ürün/) || [0, 0])[1]);
  if (adet < 20) azKategori.push(k + ':' + adet);
}
sonuc('her kategoride en az 20 ürün', azKategori.length === 0, azKategori.join(' '));
sayfa = (await m.istek('/urunler?iplik=Alpaka')).metin;
sonuc('iplik filtresi (Alpaka)', sayfa.includes('/urun/pembe-motifli-hirka') && !sayfa.includes('/urun/el-orgusu-bere'));
sonuc('arama ürün buluyor', (await m.istek('/?q=pati')).metin.includes('/urun/bebek-patigi'));
sonuc('arama iplik türünü buluyor', (await m.istek('/?q=merinos')).metin.includes('/urun/sac-orgulu-kazak'));
sonuc('arama örgücü buluyor', (await m.istek('/?q=Minik')).metin.includes('/magaza/zeynep'));
sayfa = (await m.istek('/urun/sac-orgulu-kazak')).metin;
sonuc('ürün sayfasında iplik ve hazırlanma süresi', sayfa.includes('Merinos') && sayfa.includes('12 günde örülür'));
sayfa = (await m.istek('/sitemap.xml')).metin;
sonuc('sitemap.xml', sayfa.includes('/urun/el-orgusu-bere') && sayfa.includes('/magaza/ayse') && sayfa.includes('/kategori/bebek-orguleri'));
sonuc('sitemap.xml: tarih, sıklık ve öncelik var', sayfa.includes('<lastmod>') && sayfa.includes('<changefreq>daily</changefreq>') && sayfa.includes('<priority>1.0</priority>'));
sonuc('sitemap.xml tarayıcı için görünüm betiğini bağlıyor', sayfa.includes('<script xmlns="http://www.w3.org/1999/xhtml" src="/js/sitemap.js">'));
sonuc('görünüm betiği ve stili sunuluyor', (await m.istek('/js/sitemap.js')).durum === 200 && (await m.istek('/css/sitemap.css')).durum === 200);
const harita = (await m.istek('/site-haritasi')).metin;
sonuc('site haritası ağacında dallar açılıp kapanır (<details>)', (harita.match(/<details class="dal"/g) || []).length === 14 && harita.includes('data-harita="ac"'));
sonuc('site haritasında galeri albümleri ve fotoğrafları', harita.includes('class="harita-resimler"') && /\/galeri\?album=[^"]+#resim-\d+/.test(harita));

// Ziyaretçi sayacı: aynı IP günde bir kez sayılır. Yeni oturum (gir-çık, çerez silme) sayacı artırmaz.
const sayacOku = async (c) => Number((await c.istek('/')).metin.match(/<b>([\d.]+)<\/b> ziyaretçi/)[1].replace(/\./g, ''));
const sayac1 = await sayacOku(istemci());
const gc = istemci(); await gc.giris('can', '123456');
const ctk = await gc.token(); await gc.form('/auth/cikis', {}, ctk);
await gc.giris('can', '123456');
const sayac2 = await sayacOku(istemci());
sonuc('gir-çık ve yeni oturum ziyaretçi sayacını artırmaz', sayac1 >= 1 && sayac2 === sayac1, sayac1 + ' -> ' + sayac2);
// Benzer ürünler: aynı kategoriden, ürünün kendisi ve "mağazasından" bölümündekiler tekrar etmez
sayfa = (await m.istek('/urun/amigurumi-tavsan')).metin;
const [ustKisim, benzerKismi = ''] = sayfa.split('Benzer ürünler');
const magazaKismi = kartlar(ustKisim.split('mağazasından')[1] || '');
const benzerler = kartlar(benzerKismi);
const amigurumiler = kartlar((await m.istek('/kategori/amigurumi')).metin);
sonuc('benzer ürünler aynı kategoriden, tekrar yok',
  benzerler.length === 8 && benzerler.every(x => amigurumiler.includes(x)) && !benzerler.includes('/urun/amigurumi-tavsan') && !benzerler.some(x => magazaKismi.includes(x)),
  benzerler.length + ' benzer');

// Giriş: kullanıcı adında büyük harf ve boşluk sorun olmamalı (telefon klavyesi "Can " yazabilir)
r = await istemci().giris(' Can ', '123456');
sonuc('girişte büyük/küçük harf ve boşluk önemsiz', r.durum === 302 && r.yer === '/', r.yer);
r = await istemci().giris('Can', 'yanlis99');
sonuc('yanlış şifreyle giriş olmuyor', r.durum === 200 && r.metin.includes('hatalı'));

// ================= YENİ ÜYE (alıcı + satıcı) =================
const u = istemci();
tk = await u.token('/auth/kayit');
r = await u.form('/auth/kayit', { kullaniciAdi: 'testuye', sifre: 'abcdef' }, tk);
sonuc('kayıt', r.durum === 302 && r.yer === '/', r.yer);

// Mağaza başvurusu: yeni üye ürün ekleyemez, önce admin onayı gerekir
r = await u.istek('/hesap/urun/yeni');
sonuc('mağazası olmayan ürün formuna giremez -> başvuru', r.durum === 302 && r.yer === '/hesap/magaza-basvuru', r.yer);
sonuc('menüde "Ürün ekle" yerine "Mağaza aç"', (await u.istek('/')).metin.includes('href="/hesap/magaza-basvuru" class="btn-turuncu"'));
tk = await u.token('/hesap/bilgilerim');
await u.form('/hesap/bilgilerim', { magazaAdi: 'Kaçak Mağaza', sehir: 'X' }, tk);
r = await u.istek('/hesap/urun/yeni');
sonuc('hesap bilgilerinden mağaza adı yazılamaz', r.yer === '/hesap/magaza-basvuru', r.yer);
tk = await u.token('/hesap/magaza-basvuru');
r = await u.form('/hesap/magaza-basvuru', { magazaAdi: "ayşe'nin ilmekleri", sehir: 'Bursa', hakkinda: 'Beş yıldır bere ve atkı örüyorum, yün seviyorum.' }, tk);
sonuc('başkasının mağaza adı alınamaz', r.durum === 200 && r.metin.includes('başka bir üyede var'));
r = await u.form('/hesap/magaza-basvuru', { magazaAdi: 'Test Atölye', sehir: 'Bursa', hakkinda: 'kısa' }, tk);
sonuc('kısa tanıtım reddedilir', r.durum === 200 && r.metin.includes('en az 20 karakter'));
r = await u.form('/hesap/magaza-basvuru', { magazaAdi: 'Test Atölye', sehir: 'Bursa', hakkinda: 'Beş yıldır bere ve atkı örüyorum, yün seviyorum.' }, tk);
sonuc('başvuru gönderildi', r.durum === 302 && (await u.istek('/hesap/magaza-basvuru')).metin.includes('onayı bekliyor'));
r = await u.form('/hesap/magaza-basvuru', { magazaAdi: 'İkinci Ad', sehir: 'Bursa', hakkinda: 'Beş yıldır bere ve atkı örüyorum, yün seviyorum.' }, tk);
sonuc('bekleyen varken ikinci başvuru olmaz', (await u.istek('/hesap/magaza-basvuru')).metin.includes('Zaten onay bekleyen'));
sonuc('onaydan önce hâlâ ürün eklenemez', (await u.istek('/hesap/urunlerim')).yer === '/hesap/magaza-basvuru');
sonuc('üye başvuruyu kendisi onaylayamaz (403)', (await u.form('/admin/basvurular/1/onayla', {}, tk)).durum === 403);

const ady = istemci();
await ady.giris('admin', 'admin123');
let bsayfa = (await ady.istek('/admin/basvurular')).metin;
sonuc('admin başvuruları görür (seed + yeni)', bsayfa.includes('Test Atölye') && bsayfa.includes("Can&#39;ın Örgüleri"));
// Başvurunun id'si: adının geçtiği yerden sonraki ilk "onayla" adresi
const basvuruIdBul = ad => bsayfa.slice(bsayfa.indexOf(ad)).match(/\/admin\/basvurular\/(\d+)\/onayla/)[1];
const testBasvuruId = basvuruIdBul('Test Atölye');
const canBasvuruId = basvuruIdBul('Can&#39;ın Örgüleri');
let ytk = await ady.token('/admin/basvurular');
r = await ady.form('/admin/basvurular/' + canBasvuruId + '/reddet', { cevap: '' }, ytk);
sonuc('nedensiz reddedilmez', (await ady.istek('/admin/basvurular')).metin.includes('nedenini yazın'));
r = await ady.form('/admin/basvurular/' + testBasvuruId + '/onayla', {}, ytk);
sonuc('admin onayladı', r.durum === 302 && (await ady.istek('/admin/basvurular')).metin.includes('Test Atölye mağazası açıldı'));
r = await ady.form('/admin/basvurular/' + testBasvuruId + '/onayla', {}, ytk);
sonuc('aynı başvuru iki kez onaylanmaz', (await ady.istek('/admin/basvurular')).metin.includes('zaten sonuçlandı'));
r = await ady.form('/admin/basvurular/' + canBasvuruId + '/reddet', { cevap: 'Örnek ürün fotoğrafı ekleyip tekrar başvurun.' }, ytk);
sonuc('admin nedenini yazıp reddetti', r.durum === 302);
const cg = istemci(); await cg.giris('can', '123456');
sonuc('reddedilen üye nedeni görür', (await cg.istek('/hesap/magaza-basvuru')).metin.includes('Örnek ürün fotoğrafı ekleyip'));
sonuc('onay ve red işlem kaydında', (await ady.istek('/admin/kayitlar')).metin.includes('Mağaza onayı'));
sonuc('onaylanan üyenin menüsünde "Ürün ekle"', (await u.istek('/')).metin.includes('href="/hesap/urun/yeni" class="btn-turuncu"'));

// Ürün ekleme: resimli form (multipart), CSRF anahtarı adreste
tk = await u.token('/hesap/urun/yeni');
const kategoriId = (await u.istek('/hesap/urun/yeni')).metin.match(/<option value="(\d+)"/)[1];
const fd = new FormData();
fd.append('baslik', 'Test Bere <script>alert(1)</script>'); fd.append('fiyat', '150'); fd.append('stok', '4');
fd.append('kategoriId', kategoriId); fd.append('aciklama', 'deneme'); fd.append('iplik', 'Moher'); fd.append('hazirlikGunu', '6');
fd.append('resim', new Blob([PNG], { type: 'image/png' }), 'resim.png');
r = await u.istek('/hesap/urun/yeni?_csrf=' + encodeURIComponent(tk), { method: 'POST', body: fd });
sonuc('ürün eklendi -> ürünlerim', r.durum === 302 && r.yer === '/hesap/urunlerim', r.yer);
sayfa = (await u.istek('/hesap/urunlerim')).metin;
sonuc('ürünlerimde "Onay bekliyor"', sayfa.includes('Onay bekliyor'));
sonuc('XSS kaçırıldı', sayfa.includes('&lt;script&gt;') && !sayfa.includes('<script>alert'));
const yeniSlug = sayfa.match(/href="\/urun\/(test-bere[^"]*)"/)[1];
sonuc('yüklenen resim /img/yuklenen/ adresinde', /\/img\/yuklenen\/\d+-\d+\.png/.test(sayfa));
sonuc('onaysız ürün misafire görünmez', (await m.istek('/urun/' + yeniSlug)).durum === 404);

// ================= SEPET VE ÖDEME =================
const patikId = Number(await urunId(m, 'bebek-patigi'));      // Minik İlmek (zeynep), 220 ₺, stok 8
const corapId = Number(await urunId(m, 'cizgili-yun-corap')); // Elif Örgü Evi, 240 ₺
const kart = { kartSahibi: 'TEST KART', kartNo: '4242 4242 4242 4242', sonKullanma: '12/30', cvv: '123' };
const adresBilgisi = { adSoyad: 'Misafir Alıcı', telefon: '0555 111 22 33', eposta: 'misafir@test.com', adres: 'Deneme Mah. Test Sok. No:5 Ankara' };
const sepetYaz = liste => JSON.stringify(liste);

let j = JSON.parse((await m.istek('/api/sepet?idler=' + patikId + ',' + corapId)).metin);
sonuc('sepet API ürün bilgilerini veriyor', j.length === 2 && j.some(x => x.fiyat === 220));

// Misafir: hatalı bilgiler
tk = await m.token('/odeme');
r = await m.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 1 }]), ...adresBilgisi, ...kart, kartNo: '1234' }, tk);
sonuc('hatalı kart numarası reddedildi', r.durum === 200 && r.metin.includes('16 haneli'));
r = await m.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 1 }]), ...adresBilgisi, ...kart, sonKullanma: '01/20' }, tk);
sonuc('süresi geçmiş kart reddedildi', r.metin.includes('son kullanma tarihi geçmiş'));
r = await m.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 999 }]), ...adresBilgisi, ...kart }, tk);
sonuc('stoktan fazla adet reddedildi', r.metin.includes('stokta sadece'));
r = await m.form('/odeme', { sepet: '[]', ...adresBilgisi, ...kart }, tk);
sonuc('boş sepet reddedildi', r.metin.includes('Sepetiniz boş'));
r = await m.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 1 }]), ...kart }, tk);
sonuc('misafir adres yazmadan ödeyemez', r.metin.includes('Ad soyad yazın') && r.metin.includes('Teslimat adresini'));

// Misafir: başarılı ödeme. Tarayıcıdan "fiyat: 1" gönderilse bile fiyat veritabanından alınır.
r = await m.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 2, fiyat: 1 }, { id: corapId, adet: 1 }]), ...adresBilgisi, ...kart, aliciNotu: 'Mavi olsun' }, tk);
sonuc('misafir ödemesi -> sipariş sayfası', r.durum === 302 && r.yer.startsWith('/siparis/IL-'), r.yer);
const misafirNo = r.yer.split('/')[2].split('?')[0];
sayfa = (await m.istek(r.yer)).metin;
sonuc('teşekkür sayfası, toplam veritabanı fiyatıyla (2x220 + 240 = 680)', sayfa.includes('Teşekkürler') && sayfa.includes('680 ₺'));
sonuc('kartın sadece son 4 hanesi görünüyor', sayfa.includes('**** 4242') && !sayfa.includes('4242 4242 4242 4242'));
const baska = istemci();
sonuc('başkası sipariş sayfasını göremez (404)', (await baska.istek('/siparis/' + misafirNo)).durum === 404);
r = await baska.istek('/siparis-sorgula?no=' + misafirNo + '&eposta=yanlis@test.com');
sonuc('sorgulama: yanlış e-posta reddedildi', r.metin.includes('bulunamadı'));
r = await baska.istek('/siparis-sorgula?no=' + misafirNo + '&eposta=misafir@test.com');
sonuc('sorgulama: numara + e-posta doğru -> sipariş', r.durum === 302 && (await baska.istek(r.yer)).metin.includes('Misafir Alıcı'));

// Üye: ilk alışverişte adres sorulur ve hesabına kaydedilir, sonra sadece kart bilgisi
tk = await u.token('/odeme');
sonuc('üye ilk alışverişte adres formunu görüyor', (await u.istek('/odeme')).metin.includes('name="adres"'));
r = await u.form('/odeme', { sepet: sepetYaz([{ id: patikId, adet: 1 }]), adSoyad: 'Test Üye', telefon: '05001112233', eposta: 'uye@test.com', adres: 'Üye Mah. Test Sok. No:9 Ankara', ...kart }, tk);
sonuc('üye ödemesi', r.yer.startsWith('/siparis/IL-'), r.yer);
const uyeNo = r.yer.split('/')[2].split('?')[0];
sayfa = (await u.istek('/odeme')).metin;
sonuc('ikinci alışverişte adres sorulmuyor (hesapta kayıtlı)', !sayfa.includes('name="adres"') && sayfa.includes('Üye Mah. Test Sok.'));
r = await u.form('/odeme', { sepet: sepetYaz([{ id: corapId, adet: 1 }]), ...kart }, tk);
sonuc('üye sadece kart bilgisiyle ödeyebiliyor', r.yer.startsWith('/siparis/IL-'), r.yer);
sayfa = (await u.istek('/hesap/siparislerim')).metin;
sonuc('siparişlerimde "Hazırlanıyor"', sayfa.includes(uyeNo) && sayfa.includes('Hazırlanıyor'));
r = await u.form('/hesap/yorum/' + patikId, { puan: 5, metin: 'erken yorum' }, tk);
sonuc('teslim almadan yorum yazılamaz', (await u.istek(r.yer)).metin.includes('Sadece teslim aldığınız'));

// Favori
j = await u.json('/hesap/favori/' + patikId, tk);
sonuc('favoriye ekle (JSON)', j.favori === true);
sonuc('favorilerimde görünüyor', (await u.istek('/hesap/favorilerim')).metin.includes('/urun/bebek-patigi'));
j = await u.json('/hesap/favori/' + patikId, tk);
sonuc('tekrar basınca favoriden çıkar', j.favori === false);
r = await m.istek('/hesap/favori/' + patikId, { method: 'POST', headers: { 'x-csrf-token': await m.token() } });
sonuc('misafir favorileyemez -> girişe', r.durum === 302 && r.yer.startsWith('/auth/giris'));
sonuc('üye admin paneline giremez (403)', (await u.istek('/admin')).durum === 403);

// ================= SATICI (zeynep) =================
const z = istemci();
await z.giris('zeynep', '123456');
sayfa = (await z.istek('/hesap/gelen-siparisler')).metin;
sonuc('satıcıya üye ve misafir siparişi geldi', sayfa.includes('Test Üye') && sayfa.includes('Misafir Alıcı') && sayfa.includes('Mavi olsun'));
sonuc('ödemeyle stoktan düştü (8 - 2 - 1 = 5)', (await z.istek('/urun/bebek-patigi')).metin.includes('Stok: <b>5</b>'));
// Üyenin siparişi en yeni, sayfada ilk sırada
const siparisId = sayfa.match(/\/hesap\/siparis\/(\d+)\/durum/)[1];
tk = await z.token('/hesap/gelen-siparisler');
r = await z.form('/hesap/siparis/' + siparisId + '/durum', { durum: 'teslim' }, tk);
sonuc('yanlış durum geçişi reddedildi', (await z.istek(r.yer)).metin.includes('geçirilemez'));
r = await u.form('/hesap/siparis/' + siparisId + '/durum', { durum: 'kargoda' }, await u.token());
sonuc('başkasının siparişini değiştiremez (404)', r.durum === 404);
await z.form('/hesap/siparis/' + siparisId + '/durum', { durum: 'kargoda' }, tk);
await z.form('/hesap/siparis/' + siparisId + '/durum', { durum: 'teslim' }, tk);
sonuc('alıcı "Teslim edildi" görüyor', (await u.istek('/hesap/siparislerim')).metin.includes('Teslim edildi'));

// Teslimden sonra yorum
tk = await u.token('/urun/bebek-patigi');
r = await u.form('/hesap/yorum/' + patikId, { puan: 3, metin: 'Güzel ama <b>biraz</b> küçük' }, tk);
sonuc('teslimden sonra yorum yazıldı', r.yer.startsWith('/urun/bebek-patigi'), r.yer);
sayfa = (await m.istek('/urun/bebek-patigi')).metin;
sonuc('yorum görünüyor ve ortalama güncellendi (5 ve 3 -> 4.0)', sayfa.includes('&lt;b&gt;biraz&lt;/b&gt;') && sayfa.includes('<b>4.0</b>'));

// ================= ADMİN =================
const a = istemci();
r = await a.giris('admin', 'yanlis');
sonuc('yanlış şifre reddedildi', r.durum === 200 && r.metin.includes('hatalı'));
r = await a.giris('admin', 'admin123');
sonuc('admin giriş -> /admin', r.yer === '/admin', r.yer);
tk = await a.token('/admin/urunler');
const yeniId = (await a.istek('/admin/urunler')).metin.match(new RegExp('href="/urun/' + yeniSlug + '"[\\s\\S]*?/admin/urunler/(\\d+)/onayla'))[1];
await a.form('/admin/urunler/' + yeniId + '/onayla', {}, tk);
sonuc('admin onayladı -> ürün yayında', (await m.istek('/urun/' + yeniSlug)).durum === 200);
await a.form('/admin/kategoriler', { ad: 'Cam İşleri', ikon: 'cup-straw' }, tk);
sonuc('kategori eklendi (slug: cam-isleri)', (await m.istek('/kategori/cam-isleri')).durum === 200);
const orguId = (await a.istek('/admin/kategoriler')).metin.match(/\/admin\/kategoriler\/(\d+)\/sil/)[1];
r = await a.form('/admin/kategoriler/' + orguId + '/sil', {}, tk);
sonuc('içinde ürün olan kategori silinemez', (await a.istek(r.yer)).metin.includes('Bu kategoride ürün var'));
await a.form('/admin/duyurular', { baslik: 'Çılgın Şubat İndirimleri Başladı!', icerik: 'deneme' }, tk);
sonuc('duyuru slug', (await m.istek('/duyuru/cilgin-subat-indirimleri-basladi')).durum === 200);
sonuc('admin siparişler', (await a.istek('/admin/siparisler')).metin.includes('testuye'));
sayfa = (await a.istek('/admin')).metin;
sonuc('admin panelinde ciro ve durumlar', sayfa.includes('Toplam satış') && sayfa.includes('Siparişlerin durumu'));

// ================= GALERİ =================
// Kartlardaki albüm etiketlerini say: { "İplikler": 9, ... }
const albumSay = (html) => { const s = {}; for (const x of html.matchAll(/class="galeri-album">([^<]+)</g)) s[x[1]] = (s[x[1]] || 0) + 1; return s; };
sayfa = (await m.istek('/galeri')).metin;
let say = albumSay(sayfa);
sonuc('galeri: 4 albümde 27 fotoğraf', Object.keys(say).length === 4 && Object.values(say).reduce((t, x) => t + x, 0) === 27, JSON.stringify(say));
sonuc('galeri: büyük görünümde önceki/sonraki ve sayaç', sayfa.includes('class="buyut-ok sonraki"') && sayfa.includes('1 / 27'));
sonuc('galeri: Instagram gibi noktalar, ortada dolan çubuk (her fotoğrafta 1)', (sayfa.match(/class="nokta simdiki"/g) || []).length === 27 && sayfa.includes('class="nokta uzak-3"'));
sonuc('galeri: örgücünün mağazasına bağlantı', sayfa.includes('href="/magaza/elif"'));
say = albumSay((await m.istek('/galeri?album=' + encodeURIComponent('İplikler'))).metin);
sonuc('galeri: albüm süzgeci (sadece İplikler)', JSON.stringify(say) === '{"İplikler":7}', JSON.stringify(say));
say = albumSay((await m.istek('/galeri?album=olmayan')).metin);
sonuc('galeri: olmayan albüm -> hepsi', Object.values(say).reduce((t, x) => t + x, 0) === 27);

// Admin resim yükler (albüm + örgücü), sonra siler: dosya da klasörden silinmeli
tk = await a.token('/admin/galeri');
sayfa = (await a.istek('/admin/galeri')).metin;
const elifId = sayfa.match(/<option value="(\d+)">Elif Örgü Evi</)[1];
const gfd = new FormData();
gfd.append('aciklama', 'Test kare'); gfd.append('album', 'Desenler'); gfd.append('kullaniciId', elifId);
gfd.append('resim', new Blob([PNG], { type: 'image/png' }), 'kare.png');
r = await a.istek('/admin/galeri?_csrf=' + encodeURIComponent(tk), { method: 'POST', body: gfd });
sayfa = (await m.istek('/galeri?album=Desenler')).metin;
const yuklenen = (sayfa.match(/src="(\/img\/yuklenen\/[^"]+)" alt="Test kare"/) || [])[1];
sonuc('galeri: admin resmi albüme ekledi', !!yuklenen && albumSay(sayfa).Desenler === 7, yuklenen);
sonuc('galeri: yüklenen dosya klasörden açılıyor', yuklenen && (await m.istek(yuklenen)).durum === 200);
const gfd2 = new FormData();
gfd2.append('aciklama', 'Albümsüz'); gfd2.append('resim', new Blob([PNG], { type: 'image/png' }), 'kare.png');
r = await a.istek('/admin/galeri?_csrf=' + encodeURIComponent(tk), { method: 'POST', body: gfd2 });
sonuc('galeri: albüm seçilmeden eklenmez', (await a.istek('/admin/galeri')).metin.includes('Bir albüm seçin') && !(await m.istek('/galeri')).metin.includes('Albümsüz'));
const gId = (await a.istek('/admin/galeri')).metin.match(/\/admin\/galeri\/(\d+)\/sil/)[1];   // en yeni en üstte
await a.form('/admin/galeri/' + gId + '/sil', {}, tk);
sonuc('galeri: silinince dosya da silindi (404)', !(await m.istek('/galeri')).metin.includes('Test kare') && (await m.istek(yuklenen)).durum === 404);

// ================= GÜVENLİK =================
r = await fetch(B + '/');
sonuc('güvenlik başlıkları (helmet): CSP var, X-Powered-By yok', !!r.headers.get('content-security-policy') && !r.headers.get('x-powered-by') && r.headers.get('x-frame-options') === 'SAMEORIGIN');

// Giriş deneme sınırı: gul'e 5 yanlış şifre -> doğru şifre bile 10 dakika kabul edilmez
const kilit = istemci();
let kilitMetin = '';
for (let i = 1; i <= 5; i++) kilitMetin = (await kilit.giris('gul', 'yanlis' + i)).metin;
const ucuncu = (await istemci().giris('gul', '123456')).metin;
sonuc('5 yanlış denemeden sonra giriş kilitlendi', kilitMetin.includes('Çok fazla hatalı deneme'));
sonuc('kilitliyken doğru şifre de kabul edilmez', ucuncu.includes('Çok fazla hatalı deneme') && ucuncu.includes('dakika sonra'));
r = await istemci().giris('elif', 'yanlis1'); await istemci().giris('elif', 'yanlis2'); r = await istemci().giris('elif', 'yanlis3');
sonuc('kalan deneme hakkı yazıyor', r.metin.includes('2 deneme hakkın kaldı'));
r = await istemci().giris('elif', '123456');
sonuc('doğru girişte sayaç sıfırlanıyor', r.durum === 302);

// İşlem kaydı: admin yaptığı onayı ve kilitlenen girişi görüyor
sayfa = (await a.istek('/admin/kayitlar')).metin;
sonuc('işlem kaydında ürün onayı ve kilitlenen giriş', sayfa.includes('Ürün onayı') && sayfa.includes('Giriş kilitlendi') && sayfa.includes('Kullanıcı adı: gul'));
sayfa = (await a.istek('/admin/kayitlar?islem=urun-onay')).metin;
sonuc('işlem kaydı süzgeci (?islem=urun-onay)', sayfa.includes('Ürün onayı') && !sayfa.includes('Kullanıcı adı: gul'));
sonuc('üye işlem kaydını göremez (403)', (await u.istek('/admin/kayitlar')).durum === 403);

// ================= ŞİFREMİ UNUTTUM =================
// (iki ayrı oturum: aynı oturumdan dakikada bir istek kabul ediliyor)
const sfYok = istemci();
r = await sfYok.form('/auth/sifremi-unuttum', { kimlik: 'boyle_biri_yok' }, await sfYok.token('/auth/sifremi-unuttum'));
const yokCevap = r.metin.includes('kayıtlı bir hesap varsa');
const sf = istemci();
tk = await sf.token('/auth/sifremi-unuttum');
r = await sf.form('/auth/sifremi-unuttum', { kimlik: 'CAN@ornek.com' }, tk);   // e-postayla, büyük harfle
sonuc('şifremi unuttum: hesap olsun olmasın aynı cevap', yokCevap && r.metin.includes('kayıtlı bir hesap varsa'));
sayfa = (await a.istek('/admin/eposta')).metin;
const sifirlamaAdresi = (sayfa.match(/https?:\/\/[^"<\s]+(\/auth\/sifre-yenile\/[0-9a-f]{64})/) || [])[1];
sonuc('sıfırlama bağlantısı posta kutusuna düştü (64 karakterlik kod)', !!sifirlamaAdresi, sifirlamaAdresi ? '' : 'bağlantı yok');
sonuc('yanlış kod -> geçersiz bağlantı', (await sf.istek('/auth/sifre-yenile/' + 'a'.repeat(64))).metin.includes('geçersiz ya da süresi dolmuş'));
tk = await sf.token(sifirlamaAdresi);
r = await sf.form(sifirlamaAdresi, { sifre: 'yeniSifre1', sifre2: 'baskaSifre' }, tk);
sonuc('iki şifre aynı değilse kaydedilmez', r.metin.includes('İki şifre aynı değil'));
r = await sf.form(sifirlamaAdresi, { sifre: 'yeniSifre1', sifre2: 'yeniSifre1' }, tk);
sonuc('şifre yenilendi -> girişe', r.durum === 302 && r.yer === '/auth/giris', r.yer);
sonuc('bağlantı tek kullanımlık', (await sf.istek(sifirlamaAdresi)).metin.includes('geçersiz ya da süresi dolmuş'));
sonuc('eski şifre artık çalışmıyor', (await istemci().giris('can', '123456')).durum === 200);
const c = istemci();
r = await c.giris('can', 'yeniSifre1');
sonuc('yeni şifreyle giriş', r.durum === 302 && r.yer === '/', r.yer);

// ================= MESAJLAR =================
// Örnek veride Mehmet'in kargo mesajını can henüz okumadı
sayfa = (await c.istek('/')).metin;
sonuc('menüde okunmamış mesaj rozeti', sayfa.includes('title="Okunmamış mesaj"'));
sayfa = (await c.istek('/hesap/mesajlar')).metin;
const ayicikKonusma = (sayfa.match(/href="\/hesap\/siparis\/(\d+)\/mesajlar" class="satir yeni"[\s\S]*?Amigurumi Ayıcık/) || [])[1];
sonuc('mesaj kutusunda okunmamış yazışma', !!ayicikKonusma && sayfa.includes('1 yeni'));
sayfa = (await c.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).metin;
sonuc('yazışma açılıyor (satıcının mesajı)', sayfa.includes('Kargo takip no'));
sonuc('okununca rozet kayboluyor', !(await c.istek('/')).metin.includes('title="Okunmamış mesaj"'));
tk = await c.token('/hesap/siparis/' + ayicikKonusma + '/mesajlar');
r = await c.form('/hesap/siparis/' + ayicikKonusma + '/mesajlar', { metin: 'Teşekkürler, ulaşınca <b>haber</b> veririm.' }, tk);
sayfa = (await c.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).metin;
sonuc('mesaj gönderildi ve HTML kaçırıldı', r.durum === 302 && sayfa.includes('&lt;b&gt;haber&lt;/b&gt;') && sayfa.includes('iletildi'));
const mh = istemci();
await mh.giris('mehmet', '123456');
sayfa = (await mh.istek('/')).metin;
sonuc('satıcıya rozet düştü', sayfa.includes('title="Okunmamış mesaj"'));
sonuc('satıcı mesajı görüyor', (await mh.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).metin.includes('ulaşınca'));
sonuc('alıcının ekranında "okundu" oldu', (await c.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).metin.includes('okundu'));
sonuc('başkasının yazışması açılmaz (404)', (await z.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).durum === 404);
r = await m.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar');
sonuc('misafir yazışmaya giremez -> girişe', r.durum === 302 && r.yer.startsWith('/auth/giris'));
tk = await z.token('/');
r = await z.form('/hesap/siparis/' + ayicikKonusma + '/mesajlar', { metin: 'araya giriyorum' }, tk);
sonuc('başkası mesaj yazamaz', r.durum === 404 && !(await c.istek('/hesap/siparis/' + ayicikKonusma + '/mesajlar')).metin.includes('araya giriyorum'));

// ================= TEST RAPORUNDAN GELEN DÜZELTMELER =================
// Stok: aynı ürün sepette iki ayrı satır olunca adetler toplanmalı, stok eksiye düşmemeli
const stokOku = async (id) => JSON.parse((await m.istek('/api/sepet?idler=' + id)).metin)[0].stok;
const kazakId = await urunId(m, 'sac-orgulu-kazak');
const kazakStok = await stokOku(kazakId);
tk = await m.token('/odeme');
r = await m.form('/odeme', { sepet: sepetYaz([{ id: Number(kazakId), adet: kazakStok }, { id: Number(kazakId), adet: 1 }]), ...adresBilgisi, ...kart }, tk);
sonuc('aynı ürün iki satırda: adetler toplanıyor, stok eksiye düşmüyor', r.durum === 200 && r.metin.includes('stokta sadece') && (await stokOku(kazakId)) === kazakStok, 'stok ' + kazakStok);

// Bozuk girdiler 500 değil, anlaşılır cevap vermeli
let bozuk = 0;
for (const s of ['[null]', '[1]', '[{"adet":1}]', '{"id":1,"adet":1}', '[{"id":[1,2],"adet":1}]', '[{"id":1,"adet":"1.9"}]']) {
  r = await m.form('/odeme', { sepet: s, ...adresBilgisi, ...kart }, tk);
  if (r.durum !== 200 || !r.metin.includes('Sepetiniz okunamadı')) bozuk++;
}
sonuc('bozuk sepet verisi -> "okunamadı" (500 yok)', bozuk === 0, bozuk + ' sorunlu');
const ikiKez = [await m.istek('/?q=a&q=b'), await m.istek('/siparis-sorgula?no=a&no=b&eposta=x'), await m.istek('/api/sepet?idler=1&idler=2')];
sonuc('tekrarlanan parametreler 500 vermiyor', ikiKez.every(x => x.durum === 200), ikiKez.map(x => x.durum).join(','));
sonuc('çok büyük sayfa numarası 500 vermiyor', (await m.istek('/urunler?sayfa=99999999999999999999')).durum === 200);
r = await m.istek('/urunler?sayfa=999&sirala=ucuz');
sonuc('aralık dışı sayfa -> son sayfaya yönlendirme', r.durum === 302 && r.yer.includes('sayfa=7') && r.yer.includes('sirala=ucuz'), r.yer);
sonuc('geçersiz slug -> 404 (500 değil)', (await m.istek('/urun/%00')).durum === 404 && (await m.istek('/duyuru/%27x')).durum === 404);
r = await m.istek('/siparis-sorgula?no=IL-1007&eposta=SELIN@ORNEK.COM');
sonuc('sipariş sorgulamada e-posta büyük/küçük harf önemsiz', r.durum === 302 && r.yer === '/siparis/IL-1007', r.yer);

// Giriş: başka siteye yönlendirme engelleniyor, oturum kimliği yenileniyor
const yon = istemci();
tk = await yon.token('/auth/giris');
r = await yon.istek('/auth/giris?url=' + encodeURIComponent('/\\evil.com'), { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: tk, kullaniciAdi: 'burak', sifre: '123456' }) });
sonuc('/\\evil.com yönlendirmesi engellendi', r.durum === 302 && r.yer === '/', r.yer);
const fiks = await fetch(B + '/auth/giris');
const ilkSid = fiks.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
const fiksTk = (await fiks.text()).match(/name="csrf-token" content="([^"]+)"/)[1];
const girisCevap = await fetch(B + '/auth/giris', { method: 'POST', redirect: 'manual', headers: { cookie: ilkSid, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: fiksTk, kullaniciAdi: 'burak', sifre: '123456' }) });
const girisCerezi = girisCevap.headers.getSetCookie().join(';');
const yeniSid = girisCevap.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
const eskiyleGir = await fetch(B + '/hesap/bilgilerim', { redirect: 'manual', headers: { cookie: ilkSid } });
sonuc('girişte oturum kimliği yenileniyor (eski çerez işe yaramıyor)', !!yeniSid && yeniSid !== ilkSid && eskiyleGir.status === 302);
sonuc('oturum çerezi HttpOnly ve SameSite=Lax', /HttpOnly/i.test(girisCerezi) && /SameSite=Lax/i.test(girisCerezi));

// Siparişi olan ürün silinmiyor, satıştan kalkıyor; sipariş korunuyor
tk = await a.token('/admin/urunler');
const bereId = await urunId(a, 'el-orgusu-bere');
await a.form('/admin/urunler/' + bereId + '/sil', {}, tk);
sayfa = (await c.istek('/hesap/siparislerim')).metin;
sonuc('siparişi olan ürün silinmedi, sipariş duruyor', sayfa.includes('El Örgüsü Bere') && (await m.istek('/urun/el-orgusu-bere')).durum === 404);

// Yükleme: 5 MB'tan büyük, içi resim olmayan ve "1e3" fiyatlı formlar
const yeniUrunFormu = async (baslik, fiyat, resim, dosyaAdi) => {
  const t = await z.token('/hesap/urun/yeni');
  const kat = (await z.istek('/hesap/urun/yeni')).metin.match(/<option value="(\d+)"/)[1];
  const f = new FormData();
  f.append('baslik', baslik); f.append('fiyat', fiyat); f.append('stok', '1'); f.append('kategoriId', kat);
  f.append('resim', new Blob([resim], { type: 'image/png' }), dosyaAdi);
  return z.istek('/hesap/urun/yeni?_csrf=' + encodeURIComponent(t), { method: 'POST', body: f });
};
r = await yeniUrunFormu('Büyük resim', '100', Buffer.alloc(6 * 1024 * 1024, 1), 'buyuk.png');
sonuc('5 MB\'tan büyük resim -> forma dönüp mesaj', r.durum === 302 && r.yer === '/hesap/urun/yeni' && (await z.istek(r.yer)).metin.includes('en fazla 5 MB'), r.yer);
r = await yeniUrunFormu('Sahte resim', '100', Buffer.from('bu bir metin dosyasi'), 'sahte.png');
sonuc('içi resim olmayan .png reddediliyor', r.durum === 302 && (await z.istek(r.yer)).metin.includes('resim seçmelisiniz'));
r = await yeniUrunFormu('Garip fiyat', '1e3', PNG, 'k.png');
sonuc('"1e3" gibi fiyat kabul edilmiyor', r.durum === 302 && (await z.istek(r.yer)).metin.includes('tam sayı'));

// Admin: aynı adla ikinci kategori yok ("Cam İşleri" yukarıda eklendi)
tk = await a.token('/admin/kategoriler');
await a.form('/admin/kategoriler', { ad: 'Cam İşleri', ikon: 'cup-straw' }, tk);
sonuc('aynı adla ikinci kategori eklenemiyor', (await a.istek('/admin/kategoriler')).metin.includes('zaten var'));

// Şifre sıfırlanınca o hesabın açık oturumları kapanıyor; bağlantı sitenin kendi adresiyle
const eskiOturum = istemci();
await eskiOturum.giris('zeynep', '123456');
const acikMi = (await eskiOturum.istek('/hesap/bilgilerim')).durum === 200;
const sf2 = istemci();
await sf2.form('/auth/sifremi-unuttum', { kimlik: 'zeynep' }, await sf2.token('/auth/sifremi-unuttum'));
sayfa = (await a.istek('/admin/eposta')).metin;
const zLink = sayfa.match(/(https?:\/\/[^"<\s]+?)\/auth\/sifre-yenile\/([0-9a-f]{64})/) || [];
sonuc('sıfırlama bağlantısı sitenin kendi adresiyle', zLink[1] === B, zLink[1]);
await sf2.form('/auth/sifre-yenile/' + zLink[2], { sifre: 'zeynepYeni1', sifre2: 'zeynepYeni1' }, await sf2.token('/auth/sifre-yenile/' + zLink[2]));
r = await eskiOturum.istek('/hesap/bilgilerim');
sonuc('şifre değişince eski oturum kapandı', acikMi && r.durum === 302 && r.yer.startsWith('/auth/giris'), r.yer);
await sf2.form('/auth/sifremi-unuttum', { kimlik: 'zeynep' }, await sf2.token('/auth/sifremi-unuttum'));
sayfa = (await a.istek('/admin/eposta')).metin;
sonuc('şifremi unuttum aynı oturumdan dakikada bir', sayfa.split('İlmek şifre sıfırlama').length - 1 === 2);


// ---------- Admin: kullanıcı ekleme ve yetkiler ----------
const yk = istemci(); await yk.giris('admin', 'admin123');
let ktk = await yk.token('/admin/kullanicilar');
const kSayfa = async () => (await yk.istek('/admin/kullanicilar')).metin;
r = await yk.form('/admin/kullanicilar', { kullaniciAdi: 'yeniuye', sifre: '123456', tur: 'uye' }, 'yanlis-anahtar');
sonuc('kullanıcı ekleme CSRF anahtarı olmadan reddedilir (403)', r.durum === 403 && !(await kSayfa()).includes('>yeniuye<'));
r = await yk.form('/admin/kullanicilar', { kullaniciAdi: 'CAN', sifre: '123456', tur: 'uye' }, ktk);
sonuc('alınmış kullanıcı adıyla (büyük harf) hesap açılmaz', r.durum === 400 && r.metin.includes('alınmış'));
r = await yk.form('/admin/kullanicilar', { kullaniciAdi: 'magazaci', sifre: '123456', tur: 'satici', magazaAdi: '' }, ktk);
sonuc('mağaza sahibi mağaza adı olmadan açılmaz', r.durum === 400 && r.metin.includes('mağaza adı yazın') && r.metin.includes('value="magazaci"'));
r = await yk.form('/admin/kullanicilar', { kullaniciAdi: 'magazaci', sifre: '123456', tur: 'satici', magazaAdi: 'Yeni Tezgah', sehir: 'Van', eposta: 'm@ornek.com' }, ktk);
const mk = istemci(); await mk.giris('magazaci', '123456');
sonuc('admin mağaza sahibi açtı: başvurusuz ürün ekleyebilir', r.durum === 302 && (await mk.istek('/hesap/urun/yeni')).durum === 200);
await yk.form('/admin/kullanicilar', { kullaniciAdi: 'yeniuye', sifre: '123456', tur: 'uye' }, ktk);
const nu = istemci(); await nu.giris('yeniuye', '123456');
sonuc('admin üye açtı: üye panele giremez', (await nu.istek('/admin')).durum === 403);
let ks = await kSayfa();
const kid = (ad) => ks.slice(ks.indexOf('>' + ad + '<')).match(/\/admin\/kullanicilar\/(\d+)\/rol/)[1];
r = await yk.form('/admin/kullanicilar/' + kid('yeniuye') + '/rol', { rol: 'admin' }, ktk);
const nu2 = istemci(); await nu2.giris('yeniuye', '123456');
sonuc('admin yaptı: yeni girişte panele girer', (await nu2.istek('/admin')).durum === 200);
sonuc('yetki değişince eski oturum kapandı', (await nu.istek('/hesap/bilgilerim')).durum === 302);
const benSatir = ks.slice(ks.indexOf('(sen)')).split('kullanici-satir')[0];
sonuc('admin kendi satırında yetki düğmesi görmez', ks.includes('(sen)') && !benSatir.includes('/rol'));
r = await nu2.form('/admin/kullanicilar/' + kid('yeniuye') + '/rol', { rol: 'uye' }, await nu2.token('/admin/kullanicilar'));
sonuc('admin kendi yetkisini değiştiremez', (await nu2.istek('/admin')).durum === 200);
r = await yk.form('/admin/kullanicilar/' + kid('yeniuye') + '/rol', { rol: 'uye' }, ktk);
sonuc('adminliği alındı: panele giremez', (await nu2.istek('/admin')).durum === 302);
ks = await kSayfa();
const ayseId = ks.slice(ks.indexOf('>ayse<')).match(/\/admin\/kullanicilar\/(\d+)\/magaza-kapat/)[1];
r = await yk.form('/admin/kullanicilar/' + ayseId + '/magaza-kapat', { neden: '' }, ktk);
sonuc('mağaza nedeni yazılmadan kapatılmaz', (await yk.istek('/magaza/ayse')).metin.includes("Ayşe&#39;nin İlmekleri"));
r = await yk.form('/admin/kullanicilar/' + ayseId + '/magaza-kapat', { neden: 'Test: kurallara aykırı ürün' }, ktk);
const ayseUrun = (await istemci().istek('/magaza/ayse')).metin;
sonuc('mağaza kapandı: ürünleri yayından kalktı', r.durum === 302 && !ayseUrun.includes('class="urun-kart'));
sonuc('işlem kaydına yetki işlemleri yazıldı', (await yk.istek('/admin/kayitlar?islem=kullanici-ekle')).metin.includes('magazaci (Mağaza sahibi)') &&
  (await yk.istek('/admin/kayitlar?islem=yetki-degis')).metin.includes('yeniuye admin yapıldı'));


// ================= SUNUM ÖNCESİ TESTTE BULUNANLAR =================
// (mağazası kapatılan ayse'nin hâlâ bekleyen siparişleri var)
const ay = istemci(); await ay.giris('ayse', '123456');
sonuc('mağazası kapanan satıcı gelen siparişlerine ulaşır', (await ay.istek('/')).metin.includes('href="/hesap/gelen-siparisler"') && !(await ay.istek('/')).metin.includes('href="/hesap/urunlerim"'));
const bekleyenSayfa = (await yk.istek('/admin/urunler')).metin;
const kapaliUrun = bekleyenSayfa.match(/href="\/urun\/cizgili-yun-atki"[\s\S]*?\/admin\/urunler\/(\d+)\/onayla/)[1];
await yk.form('/admin/urunler/' + kapaliUrun + '/onayla', {}, ktk);
sonuc('mağazası kapalı satıcının ürünü yayınlanamaz', (await istemci().istek('/urun/cizgili-yun-atki')).durum === 404);

// Aynı anda ödeyen iki kişi farklı sipariş numarası almalı
const alicilar = [istemci(), istemci(), istemci(), istemci()];
const anahtarlar = [];
for (const x of alicilar) anahtarlar.push(await x.token('/odeme'));
const numaralar = (await Promise.all(alicilar.map((x, i) => x.form('/odeme', { sepet: sepetYaz([{ id: corapId, adet: 1 }]), ...adresBilgisi, ...kart }, anahtarlar[i])))).map(x => x.yer);
sonuc('aynı anda ödeyenler farklı sipariş numarası alır', numaralar.every(x => x.startsWith('/siparis/IL-')) && new Set(numaralar).size === 4, numaralar.join(' '));

// deniz'in başvurusu onaylanınca gerçekten satıcı olur (sunumdaki örnek)
const dn = istemci(); await dn.giris('deniz', '123456');
sonuc('deniz onaydan önce ürün ekleyemez', (await dn.istek('/hesap/urun/yeni')).yer === '/hesap/magaza-basvuru');
bsayfa = (await yk.istek('/admin/basvurular')).metin;
await yk.form('/admin/basvurular/' + basvuruIdBul('Deniz&#39;in Yumakları') + '/onayla', {}, ktk);
sonuc('deniz onaydan sonra ürün ekleyebilir', (await dn.istek('/hesap/urun/yeni')).durum === 200);
const dtk = await dn.token('/hesap/urun/yeni');
const urunFormu = (ad, dosya) => {
  const v = new FormData();
  v.append('baslik', ad); v.append('fiyat', '100'); v.append('stok', '1'); v.append('kategoriId', kategoriId); v.append('iplik', 'Yün'); v.append('hazirlikGunu', '2');
  if (dosya) v.append('resim', dosya, 'x.png');
  return v;
};
await dn.istek('/hesap/urun/yeni?_csrf=' + encodeURIComponent(dtk), { method: 'POST', body: urunFormu('%100 Yün 150₺', new Blob([PNG], { type: 'image/png' })) });
sayfa = (await dn.istek('/hesap/urunlerim')).metin;
sonuc('slug: % ve ₺ Türkçe yazılır', sayfa.includes('href="/urun/yuzde-100-yun-150-tl"'));
const dUrunId = sayfa.match(/\/hesap\/urun\/(\d+)\/duzenle/)[1];
r = await dn.istek('/hesap/urun/' + dUrunId + '/duzenle?_csrf=' + encodeURIComponent(dtk), { method: 'POST', body: urunFormu('Değişti', new Blob(['resim degil'], { type: 'image/png' })) });
sonuc('düzenlerken sahte resim kabul edilmez', (await dn.istek(r.yer)).metin.includes('geçerli bir resim değil') && !(await dn.istek('/hesap/urunlerim')).metin.includes('Değişti'));
await dn.form('/hesap/bilgilerim', { adSoyad: 'Deniz Aydın', telefon: '05334567890', eposta: 'deniz@ornek.com', adres: 'x', magazaAdi: 'Deniz' }, dtk);
sonuc('hesap bilgilerine eksik adres yazılamaz', (await dn.istek('/hesap/bilgilerim')).metin.includes('en az 10 karakter'));

// Boşlukla biten şifre, aynı kategori adı (küçük harfle), uydurma hesap türü
await yk.form('/admin/kullanicilar', { kullaniciAdi: 'bosluklu', sifre: 'sifre12 ', tur: 'constructor' }, ktk);
sonuc('boşlukla biten şifreyle giriş yapılır', (await istemci().giris('bosluklu', 'sifre12 ')).durum === 302);
sonuc('uydurma hesap türü "Üye" sayılır', (await yk.istek('/admin/kayitlar')).metin.includes('bosluklu (Üye)'));
r = await yk.form('/admin/kategoriler', { ad: 'amigurumi' }, ktk);
sonuc('aynı kategori küçük harfle eklenemez', (await yk.istek(r.yer)).metin.includes('zaten var'));

// Arama: Türkçe harflerde büyük/küçük fark etmez
const aramaSayisi = async (q) => kartlar((await m.istek('/?q=' + encodeURIComponent(q))).metin).length;
const corapSayisi = [];
for (const q of ['Çorap', 'çorap', 'ÇORAP', 'corap']) corapSayisi.push(await aramaSayisi(q));
sonuc('arama: Çorap = çorap = ÇORAP = corap', corapSayisi[0] > 5 && new Set(corapSayisi).size === 1, corapSayisi.join(','));
sonuc('arama: % bütün ürünleri getirmez, üyeler mağaza gibi çıkmaz', await aramaSayisi('%') < 20 && !(await m.istek('/?q=defne')).metin.includes('/magaza/defne'));
sonuc('çok büyük fiyat filtresi 500 vermez', (await m.istek('/urunler?min=' + '9'.repeat(310))).durum === 200);

// Bozuk istekler 500 vermez, hata sayfasında dosya yolu görünmez
const tk5 = await yk.token();
const bozuklar = [
  [await yk.istek('/siparis/%00'), 404], [await yk.istek('/urun/%E0%A4%A'), 400],
  [await yk.form('/admin/duyurular', { baslik: 'uzun', icerik: 'x'.repeat(200000) }, tk5), 413],
  [await yk.istek('/api/nabiz', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': tk5 }, body: '{bozuk' }), 400],
];
sonuc('bozuk istekler anlaşılır hata sayfası verir', bozuklar.every(([x, d]) => x.durum === d && !x.metin.includes('node_modules') && x.metin.includes('İlmek')), bozuklar.map(([x]) => x.durum).join(','));

console.log(hataSayisi ? '\n' + hataSayisi + ' kontrol başarısız' : '\nBütün kontroller geçti');
process.exitCode = hataSayisi ? 1 : 0;
