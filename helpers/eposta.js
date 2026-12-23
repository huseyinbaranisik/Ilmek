const gidenKutusu = [];

function gonder(kime, konu, metin) {
  gidenKutusu.unshift({ kime: kime, konu: konu, metin: metin, zaman: new Date() });
  if (gidenKutusu.length > 20) gidenKutusu.pop();
  console.log("\n[E-POSTA] Kime: " + kime + "\n          Konu: " + konu + "\n" + metin + "\n");
}

module.exports = {
  gonder: gonder,
  gidenKutusu: gidenKutusu,
};
