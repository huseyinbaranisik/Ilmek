const sonGorulme = {};

function anahtar(req) {
  if (req.session && req.session.isAuth && req.session.kullanici) return "uye-" + req.session.kullanici.id;
  return "misafir-" + req.sessionID;
}

function buradayim(req) {
  sonGorulme[anahtar(req)] = Date.now();
}

function ayril(req) {
  delete sonGorulme[anahtar(req)];
}

function onlineSayisi() {
  const sinir = Date.now() - 60 * 1000;
  let sayi = 0;
  for (const kisi in sonGorulme) {
    if (sonGorulme[kisi] < sinir) {
      delete sonGorulme[kisi];
    } else {
      sayi++;
    }
  }
  return sayi;
}

module.exports = {
  buradayim: buradayim,
  ayril: ayril,
  onlineSayisi: onlineSayisi,
};
