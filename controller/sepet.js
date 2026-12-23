const crypto = require("crypto");
const Sequelize = require("sequelize");
const db = require("../data/db");
const Urun = require("../models/urun");
const Kullanici = require("../models/kullanici");
const Siparis = require("../models/siparis");
const girdi = require("../helpers/girdi");

const Op = Sequelize.Op;
const fn = Sequelize.fn;
const col = Sequelize.col;
const where = Sequelize.where;
const literal = Sequelize.literal;

function saticiAdi(kullanici) {
  if (kullanici.magazaAdi) {
    return kullanici.magazaAdi;
  }
  return kullanici.kullaniciAdi;
}

async function girisYapanUye(req) {
  if (req.session.isAuth) {
    return Kullanici.findByPk(req.session.kullanici.id);
  }
  return null;
}

function siparisNoyuOturumaYaz(req, siparisNo) {
  if (!req.session.siparisNolari) {
    req.session.siparisNolari = [];
  }
  req.session.siparisNolari.push(siparisNo);
}

function sepet(req, res) {
  res.render("sepet");
}

function idleriOku(metin) {
  const parcalar = metin.split(",");
  const idler = [];
  for (const parca of parcalar) {
    const id = Number(parca);
    if (Number.isInteger(id) && id > 0) {
      idler.push(id);
    }
  }
  return idler.slice(0, 100);
}

async function sepetBilgisi(req, res, next) {
  try {
    const idler = idleriOku(girdi.yazi(req.query.idler));
    const urunler = await Urun.findAll({ where: { id: idler, onayli: true }, include: Kullanici });
    const liste = [];
    for (const urun of urunler) {
      liste.push({
        id: urun.id,
        baslik: urun.baslik,
        fiyat: urun.fiyat,
        stok: urun.stok,
        resim: urun.resim,
        slug: urun.slug,
        satici: saticiAdi(urun.kullanici),
      });
    }
    res.json(liste);
  } catch (hata) {
    next(hata);
  }
}

async function odemeSayfasi(req, res, next) {
  try {
    const ben = await girisYapanUye(req);
    res.render("odeme", { ben: ben, hatalar: [], form: {} });
  } catch (hata) {
    next(hata);
  }
}

function bilgileriTamMi(kisi) {
  if (!kisi) return false;
  if (!kisi.adSoyad) return false;
  if (!kisi.telefon) return false;
  if (!kisi.eposta) return false;
  if (!kisi.adres) return false;
  return true;
}

function sepetiOku(metin) {
  if (!metin) {
    metin = "[]";
  }

  let sepetListesi;
  try {
    sepetListesi = JSON.parse(metin);
  } catch (e) {
    return null;
  }
  if (!Array.isArray(sepetListesi)) {
    return null;
  }

  const adetler = {};
  for (const parca of sepetListesi) {
    if (!parca || typeof parca !== "object") {
      return null;
    }
    const id = Number(parca.id);
    const adet = Number(parca.adet);
    if (!Number.isInteger(id) || id < 1) return null;
    if (!Number.isInteger(adet) || adet < 1) return null;

    if (adetler[id] === undefined) {
      adetler[id] = 0;
    }
    adetler[id] = adetler[id] + adet;
  }
  return adetler;
}

async function sepetiKontrolEt(adetler, ben, hatalar) {
  const kalemler = [];
  if (adetler === null) {
    hatalar.push("Sepetiniz okunamadı. Sepet sayfasını yenileyip tekrar deneyin.");
    return kalemler;
  }
  if (Object.keys(adetler).length == 0) {
    hatalar.push("Sepetiniz boş.");
    return kalemler;
  }

  for (const id in adetler) {
    const adet = adetler[id];
    const urun = await Urun.findOne({ where: { id: id, onayli: true } });
    if (!urun) {
      hatalar.push("Sepetinizdeki bir ürün artık satışta değil, sepetten çıkarın.");
    } else if (adet > urun.stok) {
      hatalar.push(urun.baslik + " için stokta sadece " + urun.stok + " adet var.");
    } else if (ben && urun.kullaniciId == ben.id) {
      hatalar.push(urun.baslik + " sizin ürününüz, kendi ürününüzü alamazsınız.");
    } else {
      kalemler.push({ urun: urun, adet: adet });
    }
  }
  return kalemler;
}

function teslimatBilgisi(form, ben, hatalar) {
  if (ben && bilgileriTamMi(ben)) {
    return { adSoyad: ben.adSoyad, telefon: ben.telefon, eposta: ben.eposta, adres: ben.adres };
  }

  const teslimat = {
    adSoyad: girdi.yazi(form.adSoyad).slice(0, 80),
    telefon: girdi.boslukSil(girdi.yazi(form.telefon)),
    eposta: girdi.yazi(form.eposta).toLowerCase().slice(0, 100),
    adres: girdi.yazi(form.adres).slice(0, 500),
  };
  if (teslimat.adSoyad.length < 3) {
    hatalar.push("Ad soyad yazın.");
  }
  if (!girdi.telefonMu(teslimat.telefon)) {
    hatalar.push("Telefon numarası 05xx xxx xx xx şeklinde olmalı.");
  }
  if (!girdi.epostaMi(teslimat.eposta)) {
    hatalar.push("Geçerli bir e-posta adresi yazın (ornek@site.com).");
  }
  if (teslimat.adres.length < 10) {
    hatalar.push("Teslimat adresini açık yazın.");
  }
  return teslimat;
}

function sonKullanmaBicimiDogruMu(sonKullanma) {
  const parcalar = sonKullanma.split("/");
  if (parcalar.length !== 2) {
    return false;
  }
  const ayKismi = parcalar[0];
  const yilKismi = parcalar[1];
  if (ayKismi.length < 1 || ayKismi.length > 2 || !girdi.sadeceRakamMi(ayKismi)) {
    return false;
  }
  if (yilKismi.length !== 2 || !girdi.sadeceRakamMi(yilKismi)) {
    return false;
  }
  return true;
}

function kartiKontrolEt(kart, hatalar) {
  if (kart.sahibi.length < 3) {
    hatalar.push("Kart üzerindeki ismi yazın.");
  }
  if (kart.no.length !== 16 || !girdi.sadeceRakamMi(kart.no)) {
    hatalar.push("Kart numarası 16 haneli olmalı.");
  }
  if (kart.cvv.length !== 3 || !girdi.sadeceRakamMi(kart.cvv)) {
    hatalar.push("CVV 3 haneli olmalı.");
  }

  const parcalar = kart.sonKullanma.split("/");
  const ay = parseInt(parcalar[0]);
  const yil = 2000 + parseInt(parcalar[1]);
  const bugun = new Date();
  const buYil = bugun.getFullYear();
  const buAy = bugun.getMonth() + 1;

  const ayGecerli = ay >= 1 && ay <= 12;
  if (!sonKullanmaBicimiDogruMu(kart.sonKullanma) || !ayGecerli) {
    hatalar.push("Son kullanma tarihi AA/YY şeklinde olmalı (örnek: 08/28).");
  } else if (yil < buYil || (yil == buYil && ay < buAy)) {
    hatalar.push("Kartın son kullanma tarihi geçmiş.");
  }
}

async function siparisleriKaydet(siparis) {
  const t = await db.transaction();
  try {
    for (const kalem of siparis.kalemler) {
      const sonuc = await Urun.update(
        { stok: literal("stok - " + kalem.adet) },
        { where: { id: kalem.urun.id, stok: { [Op.gte]: kalem.adet } }, transaction: t }
      );
      const degisenSatir = sonuc[0];
      if (degisenSatir === 0) {
        throw new Error("STOK:" + kalem.urun.baslik);
      }

      await Siparis.create({
        siparisNo: siparis.siparisNo,
        adet: kalem.adet,
        toplam: kalem.adet * kalem.urun.fiyat,
        adSoyad: siparis.teslimat.adSoyad,
        telefon: siparis.teslimat.telefon,
        eposta: siparis.teslimat.eposta,
        adres: siparis.teslimat.adres,
        aliciNotu: siparis.aliciNotu,
        kartSon4: siparis.kartSon4,
        urunId: kalem.urun.id,
        aliciId: siparis.aliciId,
        saticiId: kalem.urun.kullaniciId,
      }, { transaction: t });
    }
    await t.commit();
  } catch (hata) {
    await t.rollback();
    throw hata;
  }
}

async function odemeYap(req, res, next) {
  try {
    const hatalar = [];
    const form = req.body;
    const ben = await girisYapanUye(req);

    const adetler = sepetiOku(girdi.yazi(form.sepet));
    const kalemler = await sepetiKontrolEt(adetler, ben, hatalar);

    const teslimat = teslimatBilgisi(form, ben, hatalar);

    const kart = {
      sahibi: girdi.yazi(form.kartSahibi),
      no: girdi.boslukSil(girdi.yazi(form.kartNo)),
      sonKullanma: girdi.yazi(form.sonKullanma),
      cvv: girdi.yazi(form.cvv),
    };
    kartiKontrolEt(kart, hatalar);

    const formGeri = {
      adSoyad: girdi.yazi(form.adSoyad),
      telefon: girdi.yazi(form.telefon),
      eposta: girdi.yazi(form.eposta),
      adres: girdi.yazi(form.adres),
      aliciNotu: girdi.yazi(form.aliciNotu),
      kartSahibi: kart.sahibi,
      sonKullanma: kart.sonKullanma,
    };
    if (hatalar.length > 0) {
      return res.render("odeme", { ben: ben, hatalar: hatalar, form: formGeri });
    }

    if (ben && !bilgileriTamMi(ben)) {
      await ben.update(teslimat);
    }

    const siparisNo = "IL-" + Date.now() + crypto.randomInt(1000, 10000);

    let aliciNotu = girdi.yazi(form.aliciNotu).slice(0, 500);
    if (aliciNotu === "") {
      aliciNotu = null;
    }
    let aliciId = null;
    if (ben) {
      aliciId = ben.id;
    }

    try {
      await siparisleriKaydet({
        siparisNo: siparisNo,
        kalemler: kalemler,
        teslimat: teslimat,
        aliciNotu: aliciNotu,
        kartSon4: kart.no.slice(-4),
        aliciId: aliciId,
      });
    } catch (hata) {
      if (!String(hata.message).startsWith("STOK:")) {
        throw hata;
      }
      const urunAdi = hata.message.slice("STOK:".length);
      return res.render("odeme", { ben: ben, hatalar: [urunAdi + " az önce tükendi ya da stok yetmiyor. Sepetinizi güncelleyin."], form: formGeri });
    }

    siparisNoyuOturumaYaz(req, siparisNo);
    req.session.yeniSiparisNo = siparisNo;

    res.redirect("/siparis/" + siparisNo);
  } catch (hata) {
    next(hata);
  }
}

function siparisiGorebilirMi(req, satirlar) {
  const ben = req.session.kullanici;
  if (ben && ben.admin) {
    return true;
  }
  if (ben && satirlar[0].aliciId == ben.id) {
    return true;
  }
  const oturumdakiNolar = req.session.siparisNolari;
  if (oturumdakiNolar && oturumdakiNolar.includes(req.params.siparisNo)) {
    return true;
  }
  return false;
}

async function siparisDetay(req, res, next) {
  try {
    const satirlar = await Siparis.findAll({
      where: { siparisNo: req.params.siparisNo },
      include: [Urun, { model: Kullanici, as: "satici" }],
    });
    if (satirlar.length == 0) {
      return next();
    }
    if (!siparisiGorebilirMi(req, satirlar)) {
      return next();
    }

    const yeni = req.session.yeniSiparisNo === req.params.siparisNo;
    delete req.session.yeniSiparisNo;
    res.render("siparis", { satirlar: satirlar, yeni: yeni });
  } catch (hata) {
    next(hata);
  }
}

async function siparisSorgula(req, res, next) {
  try {
    const no = girdi.yazi(req.query.no).toUpperCase();
    const eposta = girdi.yazi(req.query.eposta);
    let hata = null;

    if (no && eposta) {
      const satir = await Siparis.findOne({
        where: { siparisNo: no, [Op.and]: [where(fn("lower", col("eposta")), eposta.toLowerCase())] },
      });
      if (satir) {
        siparisNoyuOturumaYaz(req, no);
        return res.redirect("/siparis/" + no);
      }
      hata = "Bu numara ve e-posta ile bir sipariş bulunamadı.";
    }
    res.render("siparis-sorgula", { no: no, eposta: eposta, hata: hata });
  } catch (hata) {
    next(hata);
  }
}

module.exports = {
  sepet: sepet,
  sepetBilgisi: sepetBilgisi,
  odemeSayfasi: odemeSayfasi,
  odemeYap: odemeYap,
  siparisDetay: siparisDetay,
  siparisSorgula: siparisSorgula,
};
