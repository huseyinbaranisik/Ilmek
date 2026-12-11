// ============================================================
//  public/js/sitemap.js - /sitemap.xml tarayıcıda açılınca düzenli görünsün
//
//  sitemap.xml arama motorları için bir XML dosyası. Tarayıcı onu normalde düz kod gibi gösterir.
//  Eskiden bunun için XSL stil dosyası bağlanırdı ama Chrome 156 XSLT desteğini kaldırdı.
//  Onun yerine XML'in içine bu betik bağlandı (<script xmlns="http://www.w3.org/1999/xhtml">):
//  tarayıcı XML'i okuyunca bu betik <url> etiketlerini okuyup aynı sayfayı tablo olarak çizer.
//  Arama motorları betiği çalıştırmaz, XML'in kendisini okur; dosya değişmez.
// ============================================================
(function () {
  const XHTML = 'http://www.w3.org/1999/xhtml';
  const HARITA = 'http://www.sitemaps.org/schemas/sitemap/0.9';
  const SIKLIK = { daily: 'Günlük', weekly: 'Haftalık', monthly: 'Aylık', yearly: 'Yıllık' };
  const SIKLIK_RENK = { daily: 'yesil', weekly: 'mavi', monthly: 'sari', yearly: 'sari' };

  // Küçük yardımcı: el('a', { href: '/' }, ['yazı', başkaEleman])
  // XML belgesinde HTML elemanı yaratmak için createElementNS(XHTML, ...) gerekir.
  function el(etiket, ozellikler, icerik) {
    const e = document.createElementNS(XHTML, etiket);
    for (const ad in ozellikler || {}) e.setAttribute(ad, ozellikler[ad]);
    for (const parca of [].concat(icerik || [])) {
      e.appendChild(typeof parca === 'string' ? document.createTextNode(parca) : parca);
    }
    return e;
  }
  function ikon(ad) { return el('i', { class: 'bi bi-' + ad }); }

  function ciz() {
    const urlset = document.documentElement;
    if (urlset.localName !== 'urlset') return;   // zaten çizilmiş

    // 1) XML'i oku: bölümler "<!-- Ürünler (160) -->" yorumlarıyla ayrılmış
    const gruplar = [];
    let grup = null;
    for (const dugum of urlset.childNodes) {
      if (dugum.nodeType === Node.COMMENT_NODE) {
        grup = { ad: dugum.data.replace(/\(\d+\)/, '').trim(), adresler: [] };
        gruplar.push(grup);
      } else if (dugum.localName === 'url' && dugum.namespaceURI === HARITA) {
        if (!grup) { grup = { ad: 'Adresler', adresler: [] }; gruplar.push(grup); }
        const oku = (ad) => { const e = dugum.getElementsByTagNameNS(HARITA, ad)[0]; return e ? e.textContent.trim() : ''; };
        grup.adresler.push({ loc: oku('loc'), lastmod: oku('lastmod'), siklik: oku('changefreq'), oncelik: oku('priority') });
      }
    }
    let toplam = 0;
    for (const g of gruplar) toplam += g.adresler.length;
    const IKONLAR = { 'Sayfalar': 'file-earmark-text', 'Kategoriler': 'tags', 'Ürünler': 'grid', 'Mağazalar': 'shop', 'Duyurular': 'megaphone' };

    // 2) Her grup için açılıp kapanan bir tablo
    const bolumler = gruplar.map(function (g) {
      const satirlar = g.adresler.map(function (a) {
        const yol = a.loc.replace(/^https?:\/\/[^/]+/, '') || '/';
        const tarih = a.lastmod ? new Date(a.lastmod).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
        const oncelik = Number(a.oncelik || 0.5);
        const cubuk = el('span', { class: 'oncelik' }, [el('span', { style: 'width:' + oncelik * 100 + '%' })]);
        return el('tr', {}, [
          el('td', {}, [el('a', { href: a.loc, class: 'adres' }, yol)]),
          el('td', { class: 'soluk tel-gizle' }, tarih),
          el('td', { class: 'tel-gizle' }, [el('span', { class: 'rozet durum-' + (SIKLIK_RENK[a.siklik] || 'sari') }, SIKLIK[a.siklik] || a.siklik || '—')]),
          el('td', { class: 'nowrap' }, [cubuk, el('span', { class: 'soluk kucuk' }, ' ' + (a.oncelik || '—'))]),
        ]);
      });
      const tablo = el('table', {}, [
        el('thead', {}, [el('tr', {}, [el('th', {}, 'Adres'), el('th', { class: 'tel-gizle' }, 'Son değişiklik'), el('th', { class: 'tel-gizle' }, 'Sıklık'), el('th', {}, 'Öncelik')])]),
        el('tbody', {}, satirlar),
      ]);
      const bolum = el('details', { class: 'grup' }, [
        el('summary', {}, [ikon(IKONLAR[g.ad] || 'link-45deg'), ' ' + g.ad + ' ', el('span', { class: 'sayi' }, String(g.adresler.length))]),
        el('div', { class: 'kaydir' }, [tablo]),
      ]);
      if (g.adresler.length <= 20) bolum.setAttribute('open', 'open');   // Ürünler (160) başta kapalı
      return bolum;
    });

    const acDugme = el('button', { type: 'button', class: 'btn-cizgi kucuk-dugme' }, [ikon('plus-square'), ' Tümünü aç']);
    const kapatDugme = el('button', { type: 'button', class: 'btn-cizgi kucuk-dugme' }, [ikon('dash-square'), ' Tümünü kapat']);
    acDugme.addEventListener('click', function () { bolumler.forEach(function (b) { b.open = true; }); });
    kapatDugme.addEventListener('click', function () { bolumler.forEach(function (b) { b.open = false; }); });

    // 3) Sayfanın tamamı
    const kok = el('html', { lang: 'tr' }, [
      el('head', {}, [
        el('meta', { name: 'viewport', content: 'width=device-width, initial-scale=1' }),
        el('title', {}, 'XML site haritası · İlmek'),
        el('link', { rel: 'icon', href: '/img/logo.svg' }),
        el('link', { rel: 'stylesheet', href: '/vendor/inter/index.css' }),
        el('link', { rel: 'stylesheet', href: '/vendor/fraunces/index.css' }),
        el('link', { rel: 'stylesheet', href: '/vendor/icons/bootstrap-icons.min.css' }),
        el('link', { rel: 'stylesheet', href: '/css/stil.css' }),       // sitenin renkleri ve koyu tema
        el('link', { rel: 'stylesheet', href: '/css/sitemap.css' }),
      ]),
      el('body', {}, [
        el('main', { class: 'xml-sayfa' }, [
          el('div', { class: 'xml-ust' }, [
            el('a', { href: '/', class: 'xml-logo' }, [el('img', { src: '/img/logo.svg', alt: '' }), 'İlmek']),
            el('a', { href: '/site-haritasi', class: 'kucuk' }, ['Site haritası sayfası ', ikon('arrow-right')]),
          ]),
          el('h1', {}, 'XML site haritası'),
          el('p', { class: 'soluk' }, [
            'Bu dosya arama motorları (Google vb.) için: sitedeki ', el('b', {}, toplam + ' adres'),
            ', en son ne zaman değiştikleri, ne sıklıkla değiştikleri ve sitedeki önemleri. ',
            'Arama motorları XML\'in kendisini okur; bu görünüm sadece tarayıcıda okunsun diye.',
          ]),
          el('div', { class: 'xml-ozet' }, gruplar.map(function (g) {
            return el('span', { class: 'xml-cip' }, [ikon(IKONLAR[g.ad] || 'link-45deg'), ' ' + g.ad + ' ', el('b', {}, String(g.adresler.length))]);
          })),
          el('div', { class: 'xml-araclar' }, [acDugme, kapatDugme]),
          el('div', { class: 'xml-gruplar' }, bolumler),
          el('p', { class: 'soluk kucuk xml-not' }, [ikon('code-slash'), ' Ham XML\'i görmek için sayfa kaynağını aç (Ctrl+U).']),
        ]),
      ]),
    ]);

    // Koyu tema: sitedeki seçimle aynı (localStorage "tema"), seçilmediyse bilgisayarın ayarı
    let tema = localStorage.getItem('tema');
    if (!tema) tema = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik';
    if (tema === 'koyu') kok.setAttribute('data-tema', 'koyu');

    document.replaceChild(kok, urlset);
  }

  // Betik XML okunurken çalışır; <url>'lerin hepsi okununca çiz
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ciz);
  else ciz();
})();
