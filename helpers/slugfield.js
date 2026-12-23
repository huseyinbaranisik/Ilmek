const slugify = require("slugify");

const options = {
  replacement: "-",
  lower: true,
  strict: true,
  locale: "tr",
  trim: true,
};

function slugField(str) {
  let metin = str.replaceAll("&", " ve ");
  metin = metin.replaceAll("%", " yüzde ");
  metin = metin.replaceAll("₺", " tl ");

  let slug = slugify(metin, options);

  slug = slug.slice(0, 100);

  while (slug.endsWith("-")) {
    slug = slug.slice(0, -1);
  }

  if (slug === "") {
    slug = "icerik";
  }
  return slug;
}

async function benzersizSlug(Model, str) {
  const temel = slugField(str);
  let slug = temel;
  let sira = 2;

  let ayniSlug = await Model.findOne({ where: { slug: slug } });
  while (ayniSlug) {
    slug = temel + "-" + sira;
    sira = sira + 1;
    ayniSlug = await Model.findOne({ where: { slug: slug } });
  }
  return slug;
}

module.exports = {
  slugField: slugField,
  benzersizSlug: benzersizSlug,
};
