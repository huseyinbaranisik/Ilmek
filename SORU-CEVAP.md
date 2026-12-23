# Sunum hazırlığı: hocanın sorabileceği sorular

Her cevabın yanında kodun bulunduğu dosya ve fonksiyon yazıyor. Sunumdan önce o dosyaları bir kez açıp oku. Kodun yapısı derste yazdığımız örnek projeyle (Apponsequelize) aynı, bu yüzden hocanın tanıdığı kalıpları göreceksin.

---

## Sunum akışı

Örnek verilerde her özellik için bekleyen bir iş var. Provadan sonra verileri başa almak için sunucuyu durdur, `ilmek.db` dosyasını sil, `npm start` ile yeniden başlat. Admin ve üyeyi aynı anda göstermek için birini normal, diğerini gizli pencerede aç. Üyelerin şifresi `123456`, admin `admin123`.

1. **Yetki isteyen üye:** `deniz` ile gir, "Mağaza aç" sayfasında başvurusu onay bekliyor. `admin` ile **Mağaza başvuruları**nda "Deniz'in Yumakları"nı onayla. deniz sayfayı yenileyince menüsünde "Ürün ekle" çıkar.
2. **Reddetme:** aynı sayfada "Kerem Toptan Tekstil"i nedenini yazıp reddet (makine örgüsü satmak istiyor). `kerem` ile girince nedeni görür.
3. **Ürün onayı:** **Ürünler**de 4 ürün bekliyor. Birini onayla, mağazada göründüğünü göster. "Akrilik İplik Paketi" el örgüsü değil, onu reddet.
4. **Kullanıcı ekleme ve yetki:** **Kullanıcılar**da "Kullanıcı ekle" ile hesap aç. `defne` için "Admin yap"a bas; tekrar girince panele girer. Bir mağazayı nedenini yazıp kapatabilirsin.
5. **Bekleyen siparişler:** `ayse` ile gir, **Gelen siparişler**de 3 sipariş hazırlanıyor, 1 sipariş kargoda. Birini kargoya ver, kargodakini teslim et. Siparişi admin değil satıcı ilerletir; admin hepsini **Siparişler**de görür.
6. **Mesaj:** ayse'nin menüsünde 2 okunmamış mesaj var (can ve deniz). Cevap yaz, alıcının hesabında göster.
7. **Yorum:** `deniz` "Amigurumi Tavşan"ı teslim aldı ama yorum yazmadı. **Siparişlerim**den yorum yaz, ortalama puan değişir.
8. **S.S.S.:** admin panelinde cevapsız 3 soru var. Birini cevapla, S.S.S. sayfasında görünür.
9. **Misafir alışverişi:** girişsiz sepete ekle, `4242 4242 4242 4242` ile öde, "Sipariş sorgula"da numara ve e-postayla bul. Hazır örnek: `IL-1007` ve `selin@ornek.com`.
10. **Kayıtlar:** en sonda **İşlem kaydı** yaptığın her şeyi, **Posta kutusu** giden (sahte) e-postaları gösterir. Posta kutusu sunucu kapanınca boşalır.

---

## Genel

**Proje ne?**
**İlmek**: el örgüsü ürünlerin pazar yeri. Şişle ve tığla ören üyeler mağaza açıp kazak, bere, bebek patiği, amigurumi gibi örgülerini ekliyor, misafirler ve üyeler sepete ekleyip ödeme yapıyor. Her ürünün iplik türü ve kaç günde örüleceği (hazırlanma süresi) yazıyor. Ödeme sahte (ders projesi): kart bilgileri kontrol ediliyor ama para çekilmiyor. Satıcı siparişi "kargoda → teslim edildi" diye ilerletiyor. Ürünü teslim alan üye yorum ve puan yazabiliyor.

**Kodu kim yazdı, neden bu kadar düz?**
Kodu bilerek basit tuttum: her controller fonksiyonu yukarıdan aşağı okunuyor, kısa yollar (`?.`, iç içe üçlü `? :`, `...` gibi) yerine düz `if` ve `for` kullandım, değişken adları Türkçe (`hata`, `sepet`, `kalemler`, `teslimat`). Böylece her satırı açıklayabiliyorum.

**Projenin yapısı nasıl?**
Derste kullandığımız **MVC** yapısı:
- `index.js`: uygulamanın girişi. Middleware'leri, route'ları ve tablo ilişkilerini tanımlıyor, sunucuyu başlatıyor.
- `models/`: tablolar (Sequelize modelleri).
- `routes/`: hangi adres hangi fonksiyona gidecek. Örnek: `router.get("/urun/:slug", controllerUser.urun)`.
- `controller/`: o adreste ne yapılacak (veritabanından oku, sayfayı göster).
- `views/`: EJS sayfaları.
- `middleware/` ve `helpers/`: araya giren fonksiyonlar ve yardımcılar.

**Route dosyaları nasıl bağlanıyor?**
`index.js` içinde `app.use("/admin", adminRouter)` gibi. `routes/admin.js` içindeki `router.get("/urunler")` böylece `/admin/urunler` adresine karşılık geliyor. Beş router var: `user` (herkes), `sepet` (sepet, ödeme, sipariş sorgulama; misafir de kullanır), `auth` (giriş/kayıt), `hesap` (üyeler), `admin`.

**Neden EJS?**
HTML'in içine `<%= %>` ile veri yazabiliyoruz. Ortak parçalar `views/partials/` içinde (üst menü, alt bilgi, ürün kartı, yorum, sipariş durumu rozeti), her sayfa onları `include` ile çağırıyor. Örneğin ürün kartı (`urun-kart.ejs`) ana sayfada, kategori sayfasında, mağazada ve favorilerde aynı dosyadan geliyor.

**Veritabanı nedir?**
**Sequelize** ile **SQLite**. Derste Sequelize'ı MySQL ile kullandık. Burada `data/db.js` içinde sadece `dialect: "sqlite"` farklı; modeller, `findAll`, `create`, `hasMany` gibi bütün kod dersteki gibi. SQLite ayrı bir sunucu gerektirmiyor, veritabanı tek bir dosya (`ilmek.db`).

**Tablolar neler, ilişkiler nasıl?**
Modeller `models/` içinde, ilişkiler `index.js` içinde, `Rol.hasMany(Kullanici, ...)` satırından başlıyor:
- `rol` 1 → çok `kullanici` (dersteki `usercategory` → `users` gibi). Roller: 1 = Admin, 2 = Üye.
- `kategori` 1 → çok `urun`.
- `kullanici` 1 → çok `urun` (satıcı). `urun.kullanici` ürünün satıcısı.
- `urun` 1 → çok `yorum`, `kullanici` 1 → çok `yorum`.
- `siparis`: sepetteki her ürün için bir satır; bir ürüne, bir satıcıya ve (üyeyse) bir alıcıya bağlı. Misafir siparişinde `aliciId` boş (null), teslimat bilgileri siparişin kendi sütunlarında (`adSoyad`, `telefon`, `eposta`, `adres`). Alıcı da satıcı da `kullanici` tablosunda olduğu için `as: "alici"` ve `as: "satici"` ile iki ayrı isimle bağlandı.
- **Favori**: `kullanici` çok ↔ çok `urun` (`belongsToMany`, ara tablo `favori`).
- Diğerleri: `duyuru`, `soru`, `galeri`, `sayac`, `ziyaret` (sayaç için IP izi) ve oturumlar için `Sessions`.

**`db.sync()` ne yapıyor?**
Modellere bakıp tablolar yoksa oluşturuyor (`index.js` en alt). Ardından `dummydata()` tablo boşsa örnek verileri ekliyor (`models/dummy-data.js`). Derste `db.sync({ alter: true })` kullandık, o değişen sütunları da günceller.

**`include` ne işe yarıyor?**
SQL'deki JOIN. Örnek: `Urun.findAll({ include: Kullanici })` ürünle birlikte satıcısını da getiriyor, EJS'te `u.kullanici.magazaAdi` diye kullanılıyor. `required: true` verilirse INNER JOIN oluyor: mağazalar sayfasında sadece en az bir onaylı ürünü olan üyeler geliyor (`controller/user.js` → `magazalar`).

**Ürün listesinde sayfalama nasıl yapıldı?**
Her sayfada 24 ürün var (`controller/user.js` → `urunler`). Adresteki `?sayfa=2` okunuyor, `Urun.findAndCountAll({ limit: 24, offset: (sayfa - 1) * 24 })` ile o sayfanın ürünleri ve toplam ürün sayısı birlikte alınıyor. `offset` baştan kaç ürünün atlanacağı. Sayfa sayısı `Math.ceil(toplam / 24)`. Sayfa düğmelerinin adresine iplik, sıralama ve fiyat seçimleri de yazılıyor, sayfa değişince filtre kaybolmuyor.

**Ürün sayfasındaki "Benzer ürünler" nasıl seçiliyor?**
Aynı kategorideki diğer ürünlerden rastgele 8 tane (`controller/user.js` → `benzerUrunler`, ürün sayfası `urunSayfasi` içinden çağrılıyor). Önce ürünün kendisi ve üstteki "... mağazasından" bölümünde gösterilen ürünlerin id'leri bir diziye konuyor, sonra `id: { [Op.notIn]: gosterilenler }` ile bunlar hariç tutuluyor, böylece aynı ürün sayfada iki kere çıkmıyor. `order: Sequelize.fn("RANDOM")` SQLite'ın `ORDER BY RANDOM()` komutu, sayfa her açıldığında farklı ürünler geliyor.

**SQL injection'a karşı ne yaptın?**
Sequelize kullanıyoruz: `Urun.findOne({ where: { slug: req.params.slug } })`. Sequelize değerleri SQL metnine olduğu gibi yapıştırmıyor: tırnak gibi özel karakterleri kaçırıyor (escape) ya da değeri ayrı parametre olarak gönderiyor. Kullanıcının yazdığı şey SQL komutu olarak çalışamıyor.

**XSS'e karşı ne yaptın?**
EJS'te `<%= %>` `<`, `>`, `"` gibi karakterleri otomatik kaçırıyor. Bir üye ürün adına ya da yoruma `<script>` yazarsa sayfada düz yazı olarak görünür, çalışmaz. `<%- %>` sadece kendi `include` dosyalarımız için kullanıldı. JavaScript'le eklenen bildirimlerde de `innerHTML` değil `textContent` kullanıldı.

**Hatalar nasıl yakalanıyor?**
Derste olduğu gibi: her controller `try { ... } catch (err) { next(err) }` yapıyor, hata `index.js` en alttaki hata middleware'ine düşüyor ve "Bir hata oluştu" sayfası gösteriliyor. Bulunamayan sayfalar için `next()` çağrılıyor, 404 middleware'i "Sayfa bulunamadı" gösteriyor.

---

## 1. Site Map

**Site haritasını nasıl yaptın?**
İki tane var, ikisi de `controller/user.js` içinde:
- `siteHaritasi`: `/site-haritasi`, ziyaretçiler için HTML sayfası. Sayfaları, mağazaları, kategorileri ve içlerindeki ürünleri, duyuruları ağaç olarak listeliyor; alt dalları (mağazalar, kategorinin ürünleri, galerinin albümleri ve içindeki fotoğraflar küçük resimleriyle) açılıp kapanıyor.
- `sitemapXml`: `/sitemap.xml`, arama motorları (Google) için XML dosyası.

XML'in adres listesi `helpers/harita.js`'teki `haritaGruplari()` fonksiyonundan geliyor.

İkisi de veritabanından **otomatik** üretiliyor. Yeni ürün, kategori ya da duyuru eklenince haritaya kendiliğinden giriyor. Onay bekleyen ürünler haritada görünmüyor.

**sitemap.xml ne işe yarar?**
Arama motorlarına sitedeki bütün adresleri bildirir. Standart biçim `<urlset><url><loc>adres</loc></url></urlset>`. Her adreste ayrıca `<lastmod>` (son değişiklik, ürün ve duyurularda), `<changefreq>` (ne sıklıkla değişir) ve `<priority>` (0.0-1.0, sitedeki önemi) var. Bölümler XML yorumlarıyla ayrılıyor (`<!-- Ürünler (160) -->`).

**Ağaçtaki dallar nasıl açılıp kapanıyor?**
HTML'in kendi `<details>`/`<summary>` etiketiyle: `<summary>`'ye tıklayınca altındaki liste açılır/kapanır, JavaScript gerekmez. Mağazalar başta açık, kategoriler kapalı (20'şer ürünle sayfa uzamasın). "Tümünü aç / Tümünü kapat" düğmeleri `public/js/site.js`'te küçük bir kod: bütün dalların `open` özelliğini değiştiriyor.

**sitemap.xml tarayıcıda nasıl tablo gibi görünüyor?**
Eskiden XML'e bir XSL stil dosyası bağlanırdı ama Chrome 156 bu özelliği (XSLT) kaldırdı. Onun yerine XML'in içine bir betik bağladık: `<script xmlns="http://www.w3.org/1999/xhtml" src="/js/sitemap.js">`. Tarayıcı XML'i okuyunca `public/js/sitemap.js` `<url>` etiketlerini okuyup aynı sayfayı gruplu, açılıp kapanan tablolar olarak çiziyor (`public/css/sitemap.css`, sitenin koyu temasıyla). Arama motorları betiği çalıştırmaz, XML'in kendisini okur. Ham XML'i görmek için Ctrl+U.

---

## 2. Ziyaretçi Sayacı

**Ziyaretçi sayacı nasıl çalışıyor?**
`middleware/locals.js`. **Aynı IP adresi günde bir kez sayılıyor.** `ziyaret` tablosunda (`models/ziyaret.js`) her satır bir adres ve bir gün: `Ziyaret.findOrCreate({ where: { iz: ipIzi(req), gun: bugun() } })` (`ziyaretciSay` fonksiyonu) yeni satır oluşturduysa (bugün ilk kez geliyor) `Sayac.increment("deger", ...)` ile sayaç 1 artıyor. Tabloda `iz` ve `gun` birlikte benzersiz (unique index), aynı adres aynı gün iki kez yazılamıyor. Oturumdaki `sayildi` sadece her sayfada veritabanına tekrar sormamak için.

**Neden oturuma değil de IP'ye bakıyorsun?**
Oturum çerezle tutuluyor; çıkış yapınca oturum siliniyor. Eskiden gir-çık yaparak ya da çerezleri silerek sayaç artırılabiliyordu. IP adresi çıkış yapınca değişmiyor, bu yüzden aynı gün tekrar sayılmıyor (test: gir, çık, tekrar gir; sayaç aynı kalıyor).

**IP adresini saklamak gizlilik sorunu değil mi?**
Adresin kendisini saklamıyoruz. Gizli bir anahtarla birlikte SHA-256 özeti alınıyor (`ipIzi()`), tabloda sadece bu 64 karakterlik iz var; özetten adres geri çıkarılamaz. Şifrelerin ve sıfırlama kodlarının özetiyle aynı mantık. Sayı sayfanın en altında (footer) ve admin panelinde görünüyor.

**Sayfayı yenileyince artıyor mu?**
Hayır, aynı oturum devam ediyor. Çerez silinirse ya da başka bir tarayıcıdan girilirse yeni ziyaretçi sayılır.

**Neden veritabanında tutuyorsun?**
Sunucu kapanıp açılınca sıfırlanmasın diye. `sayac` tablosunda `ziyaretci` satırı var.

---

## 3. Online Kullanıcı Sayısı

**Online sayısını nasıl hesaplıyorsun?**
`helpers/canli.js`. Hafızada bir nesne var: `sonGorulme = { kisi: zaman }`. Sayfa açılınca ve açık kaldıkça tarayıcı `/api/nabiz` adresine haber veriyor, o kişinin zamanı güncelleniyor. **Son 60 saniyede** haber veren kişiler çevrimiçi sayılıyor, eskiler siliniyor.

**"Kişi" ne demek, oturum numarası değil mi?**
Hayır, ve bu önemli. Anahtar giriş yapmış üye için `"uye-5"` (hesap numarası), misafir için `"misafir-<oturum numarası>"`. İlk sürümde oturum numarası kullanıyorduk ve sayı fazla çıkıyordu: 2 hesapla girince 6 kişi görünüyordu. Nedenleri:
- Girişte oturum numarası yenileniyor (oturum sabitleme saldırısına karşı `session.regenerate`), çıkışta oturum siliniyor. Eski numara 60 saniye daha listede kalıyor, aynı kişi 2-3 kez sayılıyordu. Şimdi girişte misafir hali, çıkışta hesap listeden siliniyor (`ayril()`).
- Her istek sayılıyordu; çerez göndermeyen programlar (botlar, önizleme araçları) her istekte yeni bir "kişi" oluyordu. Şimdi sadece nabız sayılıyor: nabız CSRF anahtarıyla gönderilen bir `fetch`, yani sadece sayfası açık, JavaScript çalıştıran gerçek bir tarayıcı gönderebilir.
- Aynı hesap iki sekmede ya da iki tarayıcıda açıksa da 1 kişi.

**Kullanıcı sayfada hiçbir şeye tıklamadan duruyorsa?**
`public/js/site.js` sayfa açılınca hemen ve sonra 15 saniyede bir `/api/nabiz` adresine istek atıyor ("nabız"). Sayfa açık kaldığı sürece kişi çevrimiçi görünür, sekme kapanınca 60 saniye sonra düşer. Cevapta gelen sayıyla footer'daki rakam güncelleniyor.

**Neden veritabanında değil de hafızada?**
Saniyeler içinde değişen anlık bir bilgi, kalıcı olması gerekmiyor.

**Neden Socket.io kullanmadın?**
Projeyi basit tutmak için. 15 saniyede bir istek atmak (polling) bu iş için yeterli.

---

## 4. Duyuru-Haber Modülü

**Duyurular nasıl ekleniyor?**
Admin panelinde `/admin/duyurular` sayfasındaki formdan (`controller/admin.js` → `duyuruEkle`). Başlıktan otomatik slug üretiliyor, `Duyuru.create()` ile kaydediliyor. Ana sayfada vitrinin altındaki şeritte en son duyuru görünüyor, `/duyurular` hepsini listeliyor.

**Silme neden GET değil POST?**
GET ile silme yapılırsa bir link ya da resim etiketi bile silmeyi tetikleyebilir, ayrıca CSRF koruması GET isteklerinde çalışmıyor. Veriyi değiştiren her işlem POST ile yapılıyor. (Derste ilk yöntem GET ile silmeydi, ikinci ve daha güvenli yöntem form + POST'tu, biz ikincisini kullandık.)

---

## 5. Resim Galerisi

**Galeri nasıl çalışıyor?**
`/galeri` sayfası `galeri` tablosundaki resimleri polaroid fotoğraflar gibi (CSS grid, hafif eğik beyaz çerçeveler) gösteriyor: "atölyelerden kareler". Fotoğraflar 4 albüme ayrılmış: Örerken, İplikler, Atölyeden, Desenler. Üstteki düğmeler `/galeri?album=İplikler` adresine gidiyor; controller albüm adını `Galeri.ALBUMLER` listesinde kontrol edip `where: { album }` ile süzüyor. Admin `/admin/galeri`'den albüm ve (isteğe bağlı) örgücü seçerek resim yüklüyor (`controller/admin.js` → `galeriEkle`).

**Galeri fotoğrafları ürün fotoğraflarından farklı mı?**
Evet. Ürün fotoğrafları `public/img/urunler/`, galeri fotoğrafları `public/img/galeri/` klasöründe; aynı fotoğraf iki yerde kullanılmıyor. Galeride örgünün kendisi değil süreci var: örgü ören eller, yumaklar, atölye rafları, desen yakın çekimleri.

**Fotoğrafın altındaki mağaza adı nereden geliyor?**
`galeri` tablosunda `kullaniciId` var (`Galeri.belongsTo(Kullanici)`). Boş olabiliyor; doluysa `include: Kullanici` ile örgücü de geliyor ve fotoğrafın altında mağazasına bağlantı çıkıyor. Örgücü silinirse `onDelete: "SET NULL"` sayesinde fotoğraf silinmiyor, sadece bağlantısı boşalıyor.

**Admin bir resmi silince dosya ne oluyor?**
Önce veritabanındaki satır siliniyor, sonra `fs.unlink` ile `public/img/yuklenen/` içindeki dosya da siliniyor (`controller/admin.js` → `dosyaSil`). Böylece klasörde sahipsiz dosya kalmıyor. Projeyle gelen örnek fotoğraflara dokunulmuyor, sadece yüklenenler siliniyor.

**Resme tıklayınca büyümesi nasıl oluyor?**
JavaScript kullanmadan, CSS `:target` seçicisiyle. Resim linki `#resim-3` adresine gidiyor, CSS'teki `.buyut:target` kuralı o elemanı tam ekran gösteriyor. Büyük görünümdeki önceki/sonraki okları da birer bağlantı: komşu fotoğrafın `#resim-ID` adresine gidiyor. Komşular EJS'te `(i + 1) % resimler.length` ile bulunuyor, sonuncudan sonra birinciye dönülüyor. Altta "3 / 27" gibi bir sayaç var.

**Alttaki noktalar ve kendiliğinden geçiş nasıl çalışıyor?**
Instagram'daki kaydırmalı gönderiler gibi: o anki fotoğraf ortada geniş bir çubuk, iki yanında 3'er komşu nokta (kenara doğru küçülüyor, tıklanınca o fotoğrafa gidiyor). Noktalar EJS'te `(i + k + resimler.length) % resimler.length` ile seçiliyor, yani sondan başa dönüyor. Geniş çubuğun içi hafif gri, içindeki beyaz `.dolum` CSS animasyonuyla 5 saniyede soldan sağa doluyor (`@keyframes dolum`). Animasyon bitince `public/js/site.js`'teki `animationend` olayı sağ okun adresine geçiyor. `location.replace` kullanıldığı için tarayıcının geçmişi dolmuyor; "geri" tuşu galeriye dönüyor. Fotoğrafın üstüne gelince animasyon duruyor (`animation-play-state: paused`). Bilgisayarında "hareketi azalt" ayarı açık olanlarda kendiliğinden geçiş yok.

**Resimleri nerede tutuyorsun?**
Veritabanında değil, klasörde. Örnek ürün resimleri `public/img/urunler/`, yüklenen resimler `public/img/yuklenen/`. Veritabanına sadece adres (URL) yazılıyor: `urun.resim = "/img/urunler/bere.jpg"`. EJS bunu `<img src="<%= u.resim %>">` içine koyuyor, `express.static("public")` dosyayı o adresten sunuyor.

**Ürün fotoğrafları nereden geldi, telifli mi?**
Unsplash'ten indirildi (ürünler `public/img/urunler/`, galeri `public/img/galeri/`). Unsplash Lisansı fotoğrafların ücretsiz indirilmesine ve ticari olanlar dahil her projede kullanılmasına izin veriyor, izin almak gerekmiyor. Yine de fotoğrafçıların adlarını ve fotoğrafların bağlantılarını `CREDITS.md` dosyasına yazdık. Ürün fotoğrafları 600x600 ya da 800x800 piksel kare, galeri fotoğrafları 800x600 JPG; tanesi 60-150 KB civarında, sayfa hızlı açılsın diye büyük hallerini indirmedik.

**Dosya yükleme nasıl ve güvenli mi?**
`multer` paketiyle (`helpers/yukle.js`):
- Sadece resim uzantıları kabul ediliyor: jpg, png, webp, gif.
- En fazla 5 MB.
- Dosya adı `zaman-rastgeleSayı.uzantı` olarak değiştiriliyor, çakışma olmuyor.
- SVG kabul edilmiyor, çünkü SVG içine JavaScript yazılabilir.

**Form neden `enctype="multipart/form-data"`?**
Normal formlar sadece metin gönderir. Dosya göndermek için bu biçim gerekiyor, multer da bu biçimi okuyor.

---

## 6. Admin Paneli ve Yetkilendirme

**Kaç tür kullanıcı var?**
Üç seviye:
- **Misafir**: giriş yapmamış. Ürünlere, mağazalara, yorumlara, galeriye ve duyurulara bakar, S.S.S.'e soru gönderir. **Sepet oluşturup alışveriş yapabilir**; ödemede adresini ve kart bilgilerini kendisi yazar, siparişini sonra "Sipariş sorgula" ile görür.
- **Üye**: hem alıcı hem satıcı. Alışveriş yapar (adresi ve telefonu hesabında kayıtlı, her seferinde sorulmaz), favoriler, teslim aldığı ürüne yorum yazar; kendi mağazasına ürün ekler, gelen siparişleri kargoya verir.
- **Admin**: ürünleri onaylar ya da reddeder; kategorileri, duyuruları, galeriyi, S.S.S.'i yönetir; bütün siparişleri ve kullanıcıları görür.

Rol bilgisi `rol` tablosunda (dersteki `usercategory` gibi), her kullanıcının `rolId`'si var.

**Giriş nasıl çalışıyor?**
`controller/auth.js` → `postGiris`. `Kullanici.findOne({ where: { kullaniciAdi }, include: Rol })` ile kullanıcı bulunuyor, `bcrypt.compare()` ile şifre kontrol ediliyor. Doğruysa oturuma `isAuth = 1` ve `kullanici = { id, ad, admin }` yazılıyor.

**Sayfaları nasıl koruyorsun?**
İki middleware var:
- `middleware/isAuth.js` (dersteki gibi): giriş yapılmamışsa `/auth/giris?url=...` adresine yönlendiriyor, giriş yapınca kullanıcı geldiği sayfaya dönüyor. `routes/hesap.js` içinde `router.use(isAuth)` ile o dosyadaki bütün adreslere uygulanıyor.
- `middleware/isAdmin.js`: giriş yoksa girişe yönlendiriyor, üyeyse 403 "Yetkiniz yok" gösteriyor. `routes/admin.js` içinde `router.use(isAdmin)`.

**Bir üye başkasının ürününü ya da siparişini değiştirebilir mi?**
Hayır. `controller/hesap.js` içinde her işlemde sahiplik kontrolü var: ürün düzenleme/silmede `urun.kullaniciId != req.session.kullanici.id` ise, sipariş durumunu değiştirmede `siparis.saticiId != req.session.kullanici.id` ise 404 dönüyor. Kendi ürününü satın alamıyor. Sipariş sayfasını da sadece siparişi veren üye, bu oturumda sipariş veren misafir ve admin görebiliyor.

**Şifreler nasıl saklanıyor?**
`bcrypt.hash(sifre, 10)` ile hash'lenerek (derste kullandığımız gibi). Veritabanında düz şifre yok. bcrypt her şifreye otomatik olarak rastgele bir **tuz (salt)** ekliyor, böylece aynı şifreyi kullanan iki kişinin hash'i farklı oluyor.

**Oturumlar nerede tutuluyor?**
`middleware/config_Session.js`. Dersteki gibi `connect-session-sequelize` ile veritabanındaki `Sessions` tablosunda. Sunucu yeniden başlasa da kullanıcıların girişi düşmüyor.

**Admin panelindeki istatistikler nasıl hesaplanıyor?**
`controller/admin.js` → `panel`: `Urun.count(...)`, bütün satışların toplam tutarı için `Siparis.sum("toplam")`, durumlara göre sipariş sayısı için `GROUP BY`: `Siparis.findAll({ attributes: ["durum", [fn("COUNT", col("id")), "sayi"]], group: ["durum"] })`. Favori ara tablosu için ayrı model yazmadık, Sequelize'ın oluşturduğu modele `db.models.favori.count()` ile ulaşılıyor.

---

## 7. CSRF

**CSRF nedir?**
Cross-Site Request Forgery (siteler arası istek sahteciliği). Bir satıcı sitemizde giriş yapmışken kötü niyetli başka bir siteye girerse, o site gizli bir formla bizim sitemize "şu ürünü sil" isteği gönderebilir. Tarayıcı çerezi otomatik eklediği için istek satıcıdan gelmiş gibi görünür.

**Nasıl korudun?**
Derste kullandığımız `csurf` paketiyle:
1. `index.js` içinde `app.use(csurf())`: her POST isteğinde anahtarı kontrol ediyor.
2. `middleware/csrf.js` (dersteki dosya): `res.locals.csrfToken = req.csrfToken()` ile anahtarı bütün sayfalara gönderiyor.
3. Her formda gizli alan var: `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
4. Anahtar yoksa ya da yanlışsa csurf `EBADCSRFTOKEN` hatası veriyor, hata middleware'i 403 "Güvenlik hatası" sayfası gösteriyor.

**fetch isteklerinde (favori kalbi) nasıl?**
Anahtar sayfanın `<meta name="csrf-token">` etiketinde. `site.js` bunu okuyup isteğin `x-csrf-token` başlığına ekliyor, csurf başlığa da bakıyor.

**Dosya yükleme formlarında anahtar neden adreste (`?_csrf=...`)?**
Bu formlar `multipart/form-data` biçiminde. csurf, multer'dan önce çalıştığı için o anda `req.body` boş. csurf adresteki `_csrf` değerine de baktığı için anahtarı oraya koyduk.

**Bütün formlarda var mı?**
Evet. `app.use(csurf())` bütün adreslerden (route'lardan) önce yazıldığı için sitedeki her POST isteği kontrol ediliyor; bir formda `_csrf` unutulsa o form çalışmaz, korumasız kalmaz. Yeni eklenen admin formlarında (kullanıcı ekleme, admin yapma, mağaza kapatma) da gizli alan var.

**Nasıl test edersin?**
Tarayıcının geliştirici araçlarında gizli `_csrf` alanının değerini değiştirip formu gönderirsen "Güvenlik hatası" sayfası çıkar. `test/test.mjs` de bunu deniyor: anahtarsız ya da yanlış anahtarlı form 403 alıyor, yanlış anahtarla gönderilen "kullanıcı ekle" formu hesap açmıyor.

---

## 8. Slugify

**Slug nedir, ne işe yarar?**
Başlığın URL'de kullanılabilen hali: "El Örgüsü Bere" → `el-orgusu-bere`. `/urun/5` yerine `/urun/el-orgusu-bere` hem okunaklı hem de arama motorları (SEO) için daha iyi.

**Nasıl yaptın?**
Derste kullandığımız `slugify` paketiyle, `helpers/slugfield.js` dosyasında (dersteki dosyanın aynısı). Seçenekler: `lower: true` (küçük harf), `strict: true` (özel karakterleri sil), `locale: "tr"` (Türkçe harfleri doğru çevir).

Örnek: "Çılgın Şubat İndirimleri Başladı!" → `cilgin-subat-indirimleri-basladi`

**Kategori adındaki "&" nasıl çevriliyor?**
slugify "&" işaretini İngilizce "and" yapıyor ("Bere & Şapka" → `bere-and-sapka`). Türkçe olsun diye `slugField()` içinde önce `str.replaceAll("&", " ve ")` yapıyoruz, sonuç `bere-ve-sapka` oluyor.

**Hangi sayfalarda var?**
Ürün (`/urun/sac-orgulu-kazak`), kategori (`/kategori/bere-ve-sapka`), duyuru (`/duyuru/ilmek-acildi`). Mağazalarda kullanıcı adı kullanılıyor (`/magaza/ayse`).

**Aynı başlıktan iki tane olursa?**
`benzersizSlug()` fonksiyonu veritabanına bakıyor. Slug alınmışsa sonuna `-2`, `-3` ekliyor.

**Slug'la sayfayı nasıl buluyorsun?**
`router.get("/urun/:slug", ...)` içinde `req.params.slug` ile adresteki değer okunuyor, `Urun.findOne({ where: { slug: req.params.slug } })` ile aranıyor. Bulunamazsa `next()` çağrılıyor ve 404 sayfası gösteriliyor (dersteki `viewAnc` fonksiyonu gibi).

---

## 9. Soru-Cevap (S.S.S.)

**Nasıl çalışıyor?**
- `/sss` sayfasında `yayinda: true` olan sorular listeleniyor (`controller/user.js` → `sss`).
- Ziyaretçi alttaki formdan soru gönderiyor, soru cevapsız ve yayında değil olarak kaydediliyor (`soruGonder`).
- Admin `/admin/sss` sayfasında cevapsız soruları görüyor, cevap yazınca `yayinda: true` oluyor (`controller/admin.js` → `soruCevapla`).

**Neden sorular hemen yayınlanmıyor?**
Spam ya da uygunsuz içerik doğrudan sitede görünmesin diye (moderasyon).

---

## Pazar yeri özellikleri

**Ürün ekleme ve onay nasıl?**
`/hesap/urun/yeni` (`controller/hesap.js` → `urunFormu`, `urunKaydet`). Hem "yeni" hem "düzenle" aynı formu kullanıyor: adreste `:id` varsa düzenleme. Üyenin eklediği ürün `onayli: false` kaydediliyor, admin `/admin/urunler`'den onaylayınca yayına giriyor. Admin eklerse hemen yayınlanıyor. Düzenlenen ürün tekrar onaya düşüyor. Onaysız ürünü sadece sahibi ve admin görebiliyor, misafir 404 alıyor.

**Sepet nerede tutuluyor?**
Sunucuda değil, **tarayıcıda** (`localStorage`, "sepet" anahtarı). Bu yüzden giriş yapmayan misafir de sepet oluşturabiliyor. Sepette sadece ürün id'si ve adet var: `[{ "id": 3, "adet": 2 }]`. `public/js/site.js` içindeki `sepetiOku()` / `sepetiKaydet()` fonksiyonları `JSON.parse` / `JSON.stringify` ile okuyup yazıyor. "Sepete ekle" düğmesi ürünü listeye ekliyor, ürün zaten varsa adedini artırıyor, stoktan fazlasına izin vermiyor. Üst menüdeki sepet rozeti toplam adedi gösteriyor.

**Sepet sayfası ürünlerin adını, fiyatını nereden biliyor?**
Sepette sadece id var. `site.js` sunucuya `/api/sepet?idler=3,5` isteği atıyor (`controller/sepet.js` → `sepetBilgisi`), sunucu o ürünlerin adını, fiyatını, resmini JSON olarak döndürüyor. Sayfa bu bilgiyle dolduruluyor. Ürün adları `textContent` ile yazılıyor (XSS olmasın diye `innerHTML` kullanılmıyor).

**Ödeme nasıl çalışıyor?** (`controller/sepet.js` → `odemeYap`)
1. Form gönderilirken `site.js` tarayıcıdaki sepeti gizli bir `sepet` alanına JSON olarak koyuyor.
2. Sunucu her ürünü veritabanından tekrar buluyor: hâlâ satışta mı, stok yetiyor mu, kendi ürünü mü. **Fiyat her zaman veritabanından alınıyor**; tarayıcıdan gelen sepette fiyat yok, birisi elle fiyat eklese bile dikkate alınmıyor.
3. Teslimat bilgileri: **misafir** ad soyad, telefon, e-posta ve adresi formda yazıyor. **Üyenin** bu bilgileri hesabında kayıtlıysa formda hiç sorulmuyor, hesabından alınıyor. Üye ilk kez alışveriş yapıyorsa bir kere yazıyor ve bilgiler hesabına kaydediliyor (`ben.update(teslimat)`), bir dahakine sorulmuyor. "Hesap bilgilerim" sayfasından değiştirilebiliyor.
4. Kart bilgileri herkesten her alışverişte isteniyor ve basitçe kontrol ediliyor: kart numarası 16 rakam (`kart.no.length !== 16 || !girdi.sadeceRakamMi(kart.no)`), CVV 3 rakam, son kullanma tarihi AA/YY biçiminde ve geçmemiş olmalı. Hata varsa sayfa hatalarla birlikte tekrar gösteriliyor (kart numarası ve CVV geri doldurulmuyor).
5. Her sepet ürünü için `siparis` tablosuna bir satır ekleniyor. Aynı alışverişin bütün satırlarının `siparisNo`'su aynı (`"IL-"` + zaman + rastgele 4 rakam). Rastgele kısım, aynı anda ödeyen iki kişi aynı numarayı alıp birbirinin siparişini görmesin diye. Stok aynı transaction içinde `UPDATE ... SET stok = stok - adet WHERE stok >= adet` ile düşüyor.
6. Kullanıcı "Teşekkürler" sayfasına yönlendiriliyor, o sayfa `localStorage.removeItem('sepet')` ile sepeti boşaltıyor.

**Kart bilgileri saklanıyor mu?**
Hayır. Sadece kartın **son 4 hanesi** (`kartNo.slice(-4)`) siparişe kaydediliyor, sipariş sayfasında "**** 4242" diye görünsün diye. Kart numarasının tamamı ve CVV hiçbir yere yazılmıyor. Gerçek bir sitede kart bilgileri hiç bizim sunucumuza gelmez, iyzico/Stripe gibi bir ödeme şirketinin sayfasında girilir; bu proje bir ders projesi olduğu için ödeme sahte.

**Misafir siparişini nasıl görüyor?**
Ödemeden sonra sipariş numarası oturuma yazılıyor (`req.session.siparisNolari`), aynı tarayıcıda sipariş sayfasını görebiliyor. Sonra görmek isterse "Sipariş sorgula" sayfasında sipariş numarası ve e-postasını yazıyor; ikisi eşleşirse sipariş gösteriliyor. Başka biri sadece numarayla siparişi göremiyor (404).

**Sipariş durumu nasıl ilerliyor?**
Ödeme yapıldığı için sipariş "Hazırlanıyor" diye başlıyor. Satıcı "Gelen siparişler" sayfasında önce "Kargoya verdim", sonra "Teslim edildi" düğmesine basıyor (`controller/hesap.js` → `siparisDurum`). Sadece sıradaki duruma geçilebiliyor, "hazırlanıyor"dan doğrudan "teslim"e geçilemiyor. "Siparişlerim" sayfasında siparişin hangi aşamada olduğu 3 adımlı bir çizgiyle gösteriliyor.

**Yorumu herkes yazabilir mi?**
Hayır, sadece ürünü satın alıp **teslim almış** üye (`controller/hesap.js` → `yorumKaydet`): `Siparis.findOne({ where: { urunId, aliciId, durum: "teslim" } })` yoksa yorum reddediliyor. Böylece yorumlar gerçek alıcılardan geliyor. Aynı ürüne ikinci kez yazarsa eski yorumu güncelleniyor. Her yorumdan sonra `helpers/puan.js` ürünün ortalama puanını ve yorum sayısını yeniden hesaplıyor (ürün kartlarında ve sıralamada kullanılıyor).

**Favori (kalp) nasıl çalışıyor?**
Çoka çok ilişki: `Kullanici.belongsToMany(Urun, { through: "favori", as: { singular: "favori", plural: "favoriler" } })`. `as` sayesinde `ben.addFavori(urun)`, `ben.removeFavori(urun)`, `ben.hasFavori(urun)`, `ben.getFavoriler()` fonksiyonları kendiliğinden oluşuyor. Kalbe basınca `site.js` `fetch` ile `/hesap/favori/5` adresine POST atıyor, sunucu varsa siliyor yoksa ekliyor ve `{ favori: true }` gibi JSON döndürüyor. Sayfa yenilenmiyor, kalp dolup boşalıyor ve altta bildirim çıkıyor.

**Ürün sayfasındaki "Benzer ürünler" nasıl seçiliyor?**
`controller/user.js` → `benzerUrunler`. Aynı kategoriden rastgele 8 ürün. Ürünün kendisi ve üstteki "... mağazasından" bölümünde gösterilenler `id: { [Op.notIn]: gosterilenler }` ile dışarıda bırakılıyor (notIn = listede olmayan), iki bölümde aynı ürün tekrar etmiyor. `order: Sequelize.fn("RANDOM")` ile her açılışta farklı ürünler geliyor.

**Sıralama ve fiyat filtresi?**
`/urunler?sirala=ucuz&min=100&max=500` (`controller/user.js` → `urunler`). Sıralama seçenekleri `SIRALAMALAR` nesnesinde, her birinin `sira` dizisi var. Fiyat aralığı için `Op.between` (ikisi de varsa), `Op.gte` (büyük eşit) ya da `Op.lte` (küçük eşit) kullanılıyor. Form `method="get"` olduğu için seçimler adreste görünüyor, sayfa paylaşılabiliyor. Kategori sayfası da aynı fonksiyonu kullanıyor (`/kategori/:slug`).

**İplik türü ve hazırlanma süresi nasıl tutuluyor?**
`models/urun.js` içinde iki sütun: `iplik` (metin) ve `hazirlikGunu` (sayı). Seçilebilecek iplikler aynı dosyada bir dizi: `Urun.IPLIKLER = ["Yün", "Merinos", "Alpaka", "Moher", "Pamuk", "Bambu", "Akrilik"]`. Ürün formundaki açılır liste bu diziden oluşuyor. Kaydederken `Urun.IPLIKLER.includes(req.body.iplik)` ile kontrol ediliyor, listede olmayan bir değer gönderilirse "Yün" yazılıyor. Hazırlanma süresi 1 ile 60 gün arasına sınırlanıyor. Ürün sayfasında "12 günde örülür" gibi gösteriliyor.

**İplik türüne göre süzme?**
Ürünler sayfasındaki çipler `/urunler?iplik=Alpaka` adresine gidiyor. `controller/user.js` → `urunler` fonksiyonu değer listede varsa `where.iplik = "Alpaka"` ekliyor. Sıralama ve fiyat aralığıyla birlikte de çalışıyor (çiplerin adresine diğer seçimler de ekleniyor).

**Arama?**
Üst menüdeki kutu `/?q=kazak` adresine gidiyor. Ürün adında, açıklamasında ve iplik türünde, ayrıca mağaza adında ve mağaza sahibinin kullanıcı adında arıyor. Karşılaştırma SQL'de `LIKE` ile değil JavaScript'te yapılıyor (`helpers/girdi.js` → `aramaMetni`): SQLite Türkçe harflerde büyük/küçük farkı gözettiği için "çorap" yazınca "Çorap" çıkmıyordu. Şimdi "Çorap", "ÇORAP" ve "corap" aynı sonucu veriyor. "merinos" yazınca merinos iplikten örülmüş ürünler de çıkıyor.

---

## Tasarım ve telefon

**Tasarımı nasıl yaptın?**
Bootstrap 5 + kendi `public/css/stil.css` dosyam. Bootstrap'ten navbar (telefonda hamburger menü: `navbar-toggler` + `collapse`), açılır menü (`dropdown`), ızgara (`row`, `col-md-6`) ve yardımcı sınıfları (`d-flex`, `gap-2`) kullandım. Görünüm örgüye uygun "sıcak" bir tema: krem kâğıt zemin, kiremit ve zeytin yeşili renkler, dikiş çizgisi gibi kesikli kenarlar (`outline: dashed`), el yazısı notlar, galeride polaroid fotoğraflar.

**Renkler nasıl yönetiliyor?**
`stil.css`'in başındaki `:root` içinde CSS değişkenleri: `--zemin`, `--turuncu` (kiremit), `--yesil` (zeytin) ... Bütün site bu değişkenleri kullandığı için bir rengi değiştirmek tek satır.

**Yazı tipleri?**
Üç tane, hepsi `@fontsource` paketlerinden ve `node_modules`'tan sunuluyor (internete gerek yok): **Fraunces** (başlıklar, fiyatlar), **Caveat** (el yazısı notlar: "el örgüsü" etiketi, logo altı yazısı), **Inter** (gövde yazısı). `index.js`'te `/vendor/fraunces` gibi statik yollar var.

**Telefonda nasıl görünüyor?**
- Navbar 992px altında hamburger menüye dönüşüyor (Bootstrap `navbar-expand-lg`).
- Kategori şeridi telefonda yana kaydırılıyor (`overflow-x: auto`).
- Ürün ızgarası `grid-template-columns: repeat(auto-fill, minmax(210px, 1fr))` ile ekran genişliğine göre sütun sayısını kendisi ayarlıyor, 576px altında 2 sütun.
- Ürün sayfası `col-md-6` ile bilgisayarda yan yana, telefonda alt alta.

**Sipariş adımları çizgisi nasıl yapıldı?**
`<ol class="adimlar">` listesi. CSS sayacı (`counter-increment`) her adıma numara veriyor, `::before` yuvarlak numarayı, `::after` aradaki çizgiyi çiziyor. Tamamlanan adımlar `tamam` sınıfıyla kiremit rengine dönüyor.

---

## Test

**Projeyi nasıl test ettin?**
`test/test.mjs` dosyası Node'un kendi `fetch` fonksiyonuyla siteyi gerçek bir kullanıcı gibi geziyor: misafir, üye, satıcı ve admin olarak giriş yapıyor, ürün ekliyor, sepetle ödeme yapıyor, durumu ilerletiyor, yorum yazıyor ve sonuçları kontrol ediyor (174 kontrol). Örnekler: CSRF anahtarı olmadan gönderilen form 403 alıyor; ürün adındaki `<script>` sayfada çalışmadan düz yazı görünüyor; hatalı ya da süresi geçmiş kart reddediliyor; sepete elle "fiyat: 1" yazılsa bile toplam veritabanı fiyatıyla hesaplanıyor; sipariş sayfasında kartın sadece son 4 hanesi görünüyor; misafirin siparişini başkası göremiyor; üye ikinci alışverişte adres yazmıyor; teslim almadan yorum yazılamıyor; "hazırlanıyor"dan doğrudan "teslim"e geçilemiyor. Çalıştırmak için: `ilmek.db`'yi sil, `npm start`, başka terminalde `npm test`.

---

## Olası zor sorular

**Derste MySQL kullandık, sen neden SQLite?**
Kurulum gerektirmediği için, proje her bilgisayarda `npm install` ve `npm start` ile çalışıyor. Sequelize kullandığımız için kodun geri kalanı veritabanından bağımsız. MySQL'e geçmek için `data/db.js`'te dersteki satırı yazmak ve `mysql2` paketini kurmak yeterli.

**Neden gerçek ödeme yok?**
Ders projesi olduğu için ve gerçek ödeme almak güvenlik, sözleşme ve banka entegrasyonu gerektirdiği için. Ödeme formu gerçek gibi çalışıyor (kart kontrolleri, sipariş oluşturma, stok düşme) ama para çekilmiyor. Gerçek bir sitede bu adımda iyzico ya da Stripe gibi bir ödeme şirketine bağlanılırdı.

**Aynı anda iki kişi son ürünü alırsa?**
Sipariş bir **transaction** içinde kaydediliyor ve stok koşullu düşüyor: `Urun.update({ stok: literal("stok - 2") }, { where: { id, stok: { [Op.gte]: 2 } } })`. Veritabanı bu satırı tek seferde yapar; stok yetmiyorsa hiçbir satır değişmez (`[0]` döner), hata fırlatılır ve transaction bütün siparişi geri alır. Yani iki kişi aynı anda bassa bile biri "az önce tükendi" mesajı alır, stok eksiye düşmez.

**Sepet neden sunucuda değil?**
Misafir de alışveriş yapabilsin diye ve basit olsun diye. Sunucuda tutsaydık her ziyaretçi için oturumda ya da veritabanında sepet saklamamız gerekirdi. Tarayıcıda tutmanın dezavantajı: başka bir bilgisayarda aynı sepet görünmez. Bu yüzden fiyat ve stok gibi önemli şeyleri ödeme sırasında sunucuda tekrar kontrol ediyoruz.

**`saveUninitialized: false` ne demek?**
Oturuma bir şey yazılmadıkça veritabanına kaydetme demek. Biz ziyaretçi sayacı için ilk istekte `sayildi` yazdığımız için her ziyaretçinin oturumu yine de oluşuyor.

**Sunucu yeniden başlarsa ne olur?**
Oturumlar veritabanında olduğu için kimsenin girişi düşmez. Sadece online sayısı sıfırlanır, çünkü o hafızada.

**Projeyi geliştirmek isteseydin ne eklerdin?**
Alıcı ile satıcı arasında mesajlaşma, bir ürüne birden fazla resim, kargo takip numarası, e-posta bildirimleri, şifremi unuttum, Socket.io ile anlık bildirimler.

## Güvenlik, şifremi unuttum, mesajlaşma

**Biri şifreyi deneye deneye bulmaya çalışırsa (brute force)?**
Aynı adresten aynı kullanıcı adına 5 kez yanlış şifre girilirse o ad 10 dakika kilitlenir; saldırgan adres değiştirse de aynı ada toplam 15 hatalı denemede yine kilitlenir; kilitliyken doğru şifre bile kabul edilmez (`helpers/giris-siniri.js`). Son iki hakta "2 deneme hakkın kaldı" yazar. Doğru girişte sayaç sıfırlanır. Online sayısı gibi sunucunun hafızasında tutuluyor (`{ "ip|kullaniciadi": { sayi, kilitBitis } }`), veritabanına yazmıyoruz.

**helmet ne yapıyor?**
Her cevaba güvenlik başlıkları ekliyor (`index.js`). En önemlisi **Content-Security-Policy**: sayfa sadece kendi sunucumuzdan betik, stil, resim ve yazı tipi yükleyebilir; başka bir siteden betik eklenemez (XSS'e karşı ikinci kat). `X-Frame-Options` siteyi başka bir sitenin içinde (iframe) açılmaktan korur (clickjacking). Ayrıca "X-Powered-By: Express" başlığını gizler, saldırgan hangi sunucuyu kullandığımızı kolayca göremez. Sayfalardaki küçük `<script>` blokları ve `onsubmit="return confirm(...)"` için `'unsafe-inline'` izni verdik.

**İşlem kaydı neyi tutuyor?**
`kayit` tablosu (`models/kayit.js`): ürün onayı ve silme, kategori, duyuru, S.S.S. ve galeri ekleme/silme, başarılı ve hatalı girişler, kilitlenen girişler, şifre sıfırlama istekleri. Her satırda kim (`kullaniciId`), ne (`islem`), ayrıntı, adres (`ip`) ve zaman var. `updatedAt: false`: kayıt bir kez yazılır, değiştirilmez. Admin `/admin/kayitlar` sayfasında görür, işleme göre süzer; son 24 saatteki hatalı girişler için uyarı çıkar.

**Şifremi unuttum nasıl çalışıyor?**
1. Kullanıcı adını ya da e-postasını yazar (`controller/auth.js` → `postSifremiUnuttum`).
2. `crypto.randomBytes(32)` ile tahmin edilemez 64 karakterlik bir kod üretilir. E-postaya kodun kendisi, veritabanına (`sifirlamaKodu`) kodun **SHA-256 özeti** yazılır; `sifirlamaBitis` = şimdi + 30 dakika.
3. Bağlantı açılınca kod tekrar özetlenir, `where: { sifirlamaKodu: ozet(kod), sifirlamaBitis: { [Op.gt]: new Date() } }` ile aranır.
4. Yeni şifre bcrypt ile kaydedilir, kod silinir: aynı bağlantı ikinci kez çalışmaz.

**Kodu neden özet olarak saklıyorsun?**
Şifreleri hash'lediğimiz gibi: veritabanı sızsa bile saldırgan saklanan özetten çalışan bir bağlantı üretemez. Bağlantıyı sadece e-postayı alan kişi bilir.

**Olmayan bir kullanıcı adı yazınca ne oluyor?**
Var olan hesaptakiyle **aynı** mesaj: "Bu bilgiyle kayıtlı bir hesap varsa bağlantı gönderildi." Böylece bu sayfa "hangi kullanıcı adları var?" sorusunu cevaplamak için kullanılamaz (girişteki "kullanıcı adı veya şifre hatalı" ile aynı mantık).

**E-posta gerçekten gidiyor mu?**
Hayır, ödeme gibi sahte (`helpers/eposta.js`). Gönderilen e-posta sunucu konsoluna yazılır ve admin panelindeki "Posta kutusu"nda (`/admin/eposta`) görünür; sunumda bağlantıyı oradan açabilirsin. Gerçek bir sitede `gonder()` fonksiyonu nodemailer ile SMTP'den gönderirdi ve o sayfa olmazdı.

**Mesajlaşma nasıl kurulu?**
`mesaj` tablosu (`models/mesaj.js`): metin, okundu, `siparisId`, `gonderenId`. İlişkiler `index.js`'te: `Siparis.hasMany(Mesaj)`, `Mesaj.belongsTo(Kullanici, { as: "gonderen" })` (siparişteki alıcı/satıcı gibi `as` ile isim). Her sipariş satırı ayrı bir yazışma, çünkü sepetteki ürünlerin satıcıları farklı olabilir.

**Başkasının mesajlarını okuyabilir miyim?**
Hayır. `konusmaSiparisi()` (`controller/hesap.js`) siparişin `aliciId` ya da `saticiId`'si oturumdaki kullanıcı değilse `null` döndürür, sayfa 404 olur. Yazmak için de aynı kontrol var. Misafir siparişinde alıcının hesabı olmadığı için mesajlaşma kapalı.

**Okunmamış mesaj sayısı nereden geliyor?**
`middleware/locals.js`: `Mesaj.count({ where: { okundu: false, gonderenId: { [Op.ne]: ben.id } }, include: { model: Siparis, where: { [Op.or]: [{ aliciId: ben.id }, { saticiId: ben.id }] } } })`. Yani: benim alıcı ya da satıcı olduğum siparişlerde, başkasının yazdığı, okunmamış mesajlar. Yazışma açılınca `Mesaj.update({ okundu: true }, ...)` ile hepsi okundu olur, rozet kaybolur.

## Test raporundan sonra yapılan düzeltmeler

**Ürün formunda geniş bir resim seçince ne oluyordu?**
Önizleme resmi kendi boyunda çiziliyordu, formun üstüne taşıyordu. Şimdi `#resim-onizleme` kare kırpılıyor (`aspect-ratio: 1; object-fit: cover`), ürün kartında görüneceği gibi.

**Siparişi olan bir ürünü silersem ne olur?**
Eskiden `onDelete: "CASCADE"` yüzünden ürünle birlikte alıcının siparişi de siliniyordu. Şimdi ilişki `RESTRICT` (`index.js`): siparişi olan ürün silinmez, `onayli: false` yapılıp satıştan kaldırılır, siparişler korunur.

**Uzantısı .jpg olan ama resim olmayan bir dosya yüklenirse?**
`helpers/yukle.js` dosyanın ilk baytlarına bakıyor (jpg `ffd8ff`, png `89504e47`, gif, webp). Resim değilse dosya silinir, form "resim seç" hatası verir. Ürün silinince ya da resmi değişince eski dosya da siliniyor (`helpers/dosya.js`), klasörde sahipsiz resim kalmıyor.

**Formdan gelen her değeri neden `yazi()` ile okuyorsun?**
`req.body.ad` beklenmedik şekilde bir dizi ya da nesne gelebilir (`ad[]=x`). `helpers/girdi.js` içindeki `yazi()` metin değilse boş döndürür ve boşlukları kırpar; `tamSayi()` sadece rakamdan oluşan değeri kabul eder. Böylece "12abc" fiyat, "-5" stok gibi değerler reddediliyor.

**Şifre değişince açık kalan diğer oturumlar ne oluyor?**
Kullanıcı tablosunda `oturumSurumu` var. Girişte oturuma bu sayı yazılır; şifre sıfırlanınca sayı bir artar. `middleware/locals.js` her istekte oturumdaki sayıyla veritabanındakini karşılaştırır, farklıysa oturumu kapatır. Girişte `req.session.regenerate` ile yeni oturum kimliği de alınıyor (session fixation'a karşı).

**Giriş sonrası `?url=` ile başka siteye yönlendirme yapılabilir mi?**
Hayır. `donusAdresi()` sadece `/` ile başlayan site içi adresleri kabul ediyor; `//kotu.site` ve ters bölü içeren adresler ana sayfaya döner.

## Mağaza başvurusu

**Herkes mağaza açabiliyor mu?**
Hayır. Eskiden üye "Hesap bilgilerim"de mağaza adı yazınca satıcı oluyordu. Şimdi `basvuru` tablosu var (`models/basvuru.js`): üye mağaza adı, şehir ve kısa bir tanıtımla başvurur, admin `/admin/basvurular` sayfasında onaylar ya da nedenini yazıp reddeder. Onaylanınca bilgiler `Kullanici` tablosuna kopyalanır. Mağaza adı olan üye satıcıdır.

**Mağazası olmayan ürün ekleme adresini elle yazarsa?**
`routes/hesap.js`'te ürün adreslerinin hepsinde `isSatici` middleware'i var (`middleware/isSatici.js`). Mağazası yoksa başvuru sayfasına yönlenir. `isSatici` multer'dan (`resimYukle`) önce çalıştığı için gönderdiği dosya diske hiç yazılmaz. "Hesap bilgilerim" formuna elle `magazaAdi` eklese de kaydedilmez.

**Onaylarken neden transaction?**
İki tablo birlikte değişiyor: kullanıcıya mağaza adı yazılıyor, başvuru "onaylandı" oluyor. Biri olup diğeri olmazsa (ör. mağazası açık ama başvuru hâlâ bekliyor görünür) veri tutarsız kalır. `const t = await db.transaction()` ile başlıyor, iki `update` de `{ transaction: t }` ile yapılıyor; ikisi de olursa `t.commit()`, biri hata verirse `t.rollback()` ikisini de geri alıyor (`magazayiAc` fonksiyonu).

**Aynı mağaza adını iki kişi alabilir mi?**
Hayır. `helpers/magaza.js` hem açık mağazalara hem bekleyen başvurulara bakar, büyük/küçük harfe bakmaz. SQLite'ın `lower()` fonksiyonu "İ" gibi Türkçe harfleri küçültmediği için karşılaştırma JavaScript'te `toLocaleLowerCase("tr")` ile yapılıyor. Admin onaylarken de tekrar kontrol ediliyor.

**Admin kullanıcı ekleyip yetki verebiliyor mu?**
Evet, `/admin/kullanicilar` sayfasında (`controller/admin.js`: `kullaniciEkle`, `rolDegistir`, `magazaKapat`).
- **Kullanıcı ekle:** kullanıcı adı, şifre, isteğe bağlı e-posta ve hesap türü: Üye, Mağaza sahibi ya da Admin. Kayıt sayfasındaki kurallar aynen geçerli (ad 3-20 karakter, şifre en az 6, büyük/küçük harf farkıyla aynı ad olmaz), şifre bcrypt ile saklanıyor. "Mağaza sahibi" seçilince mağaza adı da isteniyor; admin kendisi açtığı için başvuru gerekmiyor. Şifre e-postayla gönderilmiyor.
- **Admin yap / Üye yap:** `rolId` değişiyor (1 = Admin, 2 = Üye). Kişinin `oturumSurumu` da 1 artıyor, böylece açık oturumu kapanıyor; tekrar girince yeni yetkisiyle giriyor. Aksi halde adminliği alınan biri çıkış yapana kadar panelde kalırdı, çünkü "admin mi?" bilgisi girişte oturuma yazılıyor.
- **Admin kendi yetkisini değiştiremez:** kendi satırında düğme yok, sunucu da reddediyor. Böylece son admin kendini yanlışlıkla üye yapıp paneli sahipsiz bırakamaz.
- **Mağazayı kapat:** nedeni yazılıyor; mağaza adı siliniyor ve ürünleri yayından kalkıyor (`onayli: false`), ikisi bir transaction içinde. Kişi üye olarak kalıyor, isterse tekrar başvuruyor.
- Hepsi işlem kaydına (`/admin/kayitlar`) yazılıyor: "Kullanıcı ekleme", "Yetki değişikliği", "Mağaza kapatma".

**Reddedilen üye ne yapar?**
Başvuru sayfasında nedeni görür; form eski bilgileriyle dolu gelir, düzeltip tekrar başvurur. Aynı anda sadece bir bekleyen başvuru olabilir. Onay ve red işlem kaydına yazılır, üyeye (sahte) e-posta gider.

