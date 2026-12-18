import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const outDir = path.resolve("public/images/tours/places");
await mkdir(outDir, { recursive: true });

const jobs = [
  ["kutaisi", "Kutaisi Georgia city"],
  ["gelati", "Gelati Monastery Georgia"],
  ["sataplia", "Sataplia Cave Georgia"],
  ["martvili", "Martvili Canyon Georgia"],
  ["tbilisi", "Tbilisi old town panorama"],
  ["narikala", "Narikala Fortress Tbilisi"],
  ["gergeti", "Gergeti Trinity Church"],
  ["sighnaghi", "Sighnaghi Georgia"],
  ["jvari", "Jvari monastery Mtskheta"],
  ["batumi", "Batumi boulevard Georgia"],
  ["makhuntseti", "Makhuntseti waterfall Georgia"],
  ["batumi-garden", "Batumi Botanical Garden"],
  ["yerevan", "Yerevan Republic Square"],
  ["garni", "Garni Temple Armenia"],
  ["sevan", "Lake Sevan Armenia"],
  ["kotor", "Kotor Bay Montenegro"],
  ["perast", "Our Lady of the Rocks Perast"],
  ["lovcen", "Lovcen Montenegro mausoleum"],
  ["istanbul", "Istanbul historic peninsula"],
  ["hagia", "Hagia Sophia Istanbul"],
  ["bosphorus", "Bosphorus Istanbul cruise"],
  ["acropolis", "Acropolis Athens Parthenon"],
  ["colosseum", "Colosseum Rome"],
  ["sagrada", "Sagrada Familia Barcelona"],
  ["pyramids", "Giza pyramids Egypt"],
  ["mosque", "Sheikh Zayed Grand Mosque"],
  ["charles", "Charles Bridge Prague"],
  ["parliament", "Hungarian Parliament Building Budapest"],
  ["dubrovnik", "Dubrovnik city walls"],
  ["schonbrunn", "Schonbrunn Palace Vienna"],
];

const ua = "RentAirportCarsTourPhotos/1.0 (tour place photos; contact info@rentairportcars.com)";

async function findThumb(query) {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `${query} filetype:bitmap`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", "6");
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|mime|size");
  url.searchParams.set("iiurlwidth", "1600");
  url.searchParams.set("format", "json");
  const res = await fetch(url, { headers: { "User-Agent": ua } });
  if (!res.ok) throw new Error(`${query} search ${res.status}`);
  const data = await res.json();
  const pages = Object.values(data.query?.pages || {});
  const photo = pages.find((page) => {
    const info = page.imageinfo?.[0];
    if (!info?.thumburl) return false;
    const mime = String(info.mime || "");
    const title = String(page.title || "").toLowerCase();
    if (!mime.startsWith("image/") || mime.includes("svg")) return false;
    if (/logo|icon|map|flag|coat|diagram|stamp/.test(title)) return false;
    return true;
  });
  if (!photo) return null;
  return { title: photo.title, thumb: photo.imageinfo[0].thumburl };
}

const saved = [];
for (const [name, query] of jobs) {
  try {
    const hit = await findThumb(query);
    if (!hit) {
      console.log("MISS", name);
      continue;
    }
    const res = await fetch(hit.thumb, { headers: { "User-Agent": ua } });
    if (!res.ok) {
      console.log("FAIL", name, res.status);
      continue;
    }
    const input = Buffer.from(await res.arrayBuffer());
    const webp = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();
    await writeFile(path.join(outDir, `${name}.webp`), webp);
    saved.push(name);
    console.log("OK", name, webp.length, hit.title);
  } catch (error) {
    console.log("ERR", name, error instanceof Error ? error.message : error);
  }
}
console.log("SAVED", saved.join(","));
