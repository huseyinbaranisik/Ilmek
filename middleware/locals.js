const crypto = require("crypto");
const Op = require("sequelize").Op;
const Sayac = require("../models/sayac");
const Ziyaret = require("../models/ziyaret");
const Kullanici = require("../models/kullanici");
const Kategori = require("../models/kategori");
const Siparis = require("../models/siparis");
const Mesaj = require("../models/mesaj");
const Basvuru = require("../models/basvuru");
const canli = require("../helpers/canli");

const IZ_ANAHTARI = process.env.OTURUM_ANAHTARI || "ilmek-ziyaret-izi";

function ipIzi(req) {
  let ip = req.ip;
  if (!ip) {
    ip = "";
  }
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice("::ffff:".length);
  }
  return crypto.createHash("sha256").update(IZ_ANAHTARI + ip).digest("hex");
}

function bugun() {
  const t = new Date();
  const yil = t.getFullYear();
  const ay = String(t.getMonth() + 1).padStart(2, "0");
  const gun = String(t.getDate()).padStart(2, "0");
  return yil + "-" + ay + "-" + gun;
}

async function ziyaretciSay(req) {
  if (req.session.sayildi) return;
  if (req.method !== "GET") return;
  if (req.path.startsWith("/api/")) return;

  try {
    const sonuc = await Ziyaret.findOrCreate({ where: { iz: ipIzi(req), gun: bugun() } });
    const yeniOlusturuldu = sonuc[1];
    if (yeniOlusturuldu) {
      await Sayac.increment("deger", { where: { ad: "ziyaretci" } });
    }
  } catch (hata) {
    if (hata.name !== "SequelizeUniqueConstraintError") {
      throw hata;
    }
  }
  req.session.sayildi = true;
}

function varsayilanlar(res) {
  res.locals.kullanici = null;
  res.locals.favoriIdler = [];
  res.locals.yeniSiparis = 0;
  res.locals.okunmamisMesaj = 0;
  res.locals.saticiyim = false;
  res.locals.satisVar = false;
  res.locals.bekleyenBasvuru = 0;
}

async function uyeBilgileri(req, res) {
  const ben = await Kullanici.findByPk(req.session.kullanici.id);

  if (!ben || ben.oturumSurumu !== req.session.kullanici.surum) {
    delete req.session.isAuth;
    delete req.session.kullanici;
    return;
  }

  res.locals.kullanici = req.session.kullanici;

  if (ben.magazaAdi) {
    res.locals.saticiyim = true;
  }

  if (req.session.kullanici.admin) {
    res.locals.bekleyenBasvuru = await Basvuru.count({ where: { durum: "bekliyor" } });
  }

  const favoriler = await ben.getFavoriler();
  for (const urun of favoriler) {
    res.locals.favoriIdler.push(urun.id);
  }

  res.locals.yeniSiparis = await Siparis.count({ where: { saticiId: ben.id, durum: "hazirlaniyor" } });

  const satisSayisi = await Siparis.count({ where: { saticiId: ben.id } });
  if (satisSayisi > 0) {
    res.locals.satisVar = true;
  }

  res.locals.okunmamisMesaj = await Mesaj.count({
    where: { okundu: false, gonderenId: { [Op.ne]: ben.id } },
    include: { model: Siparis, where: { [Op.or]: [{ aliciId: ben.id }, { saticiId: ben.id }] } },
  });
}

function tarihYaz(tarih) {
  return new Date(tarih).toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
}

function saatYaz(tarih) {
  return new Date(tarih).toLocaleString("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function tl(sayi) {
  return sayi.toLocaleString("tr-TR") + " ₺";
}

function yildiz(puan) {
  const dolu = Math.round(puan);
  return "★".repeat(dolu) + "☆".repeat(5 - dolu);
}

async function locals(req, res, next) {
  try {
    await ziyaretciSay(req);
    const sayac = await Sayac.findByPk("ziyaretci");

    varsayilanlar(res);
    if (req.session.isAuth) {
      await uyeBilgileri(req, res);
    }

    res.locals.menuKategoriler = await Kategori.findAll({ order: [["id", "ASC"]] });

    if (sayac) {
      res.locals.ziyaretci = sayac.deger;
    } else {
      res.locals.ziyaretci = 0;
    }
    res.locals.online = canli.onlineSayisi();
    res.locals.yol = req.path;
    res.locals.DURUMLAR = Siparis.DURUMLAR;

    res.locals.tarihYaz = tarihYaz;
    res.locals.saatYaz = saatYaz;
    res.locals.tl = tl;
    res.locals.yildiz = yildiz;

    if (req.session.mesaj) {
      res.locals.mesaj = req.session.mesaj;
    } else {
      res.locals.mesaj = null;
    }
    delete req.session.mesaj;

    next();
  } catch (hata) {
    next(hata);
  }
}

module.exports = locals;
