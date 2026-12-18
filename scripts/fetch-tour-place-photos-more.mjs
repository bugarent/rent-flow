import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const outDir = path.resolve("public/images/tours/places");
const ua = "RentAirportCarsTourPhotos/1.0 (tour place photos; contact info@rentairportcars.com)";

const files = [
  ["kutaisi", "File:Kutaisi_2024.jpg"],
  ["kutaisi", "File:Bagrati_Cathedral_in_Kutaisi.jpg"],
  ["kutaisi", "File:White_Bridge,_Kutaisi.jpg"],
  ["narikala", "File:Narikala_fortress.jpg"],
  ["narikala", "File:Narikala_Fortress,_Tbilisi.jpg"],
  ["sighnaghi", "File:Signagi_Georgia.jpg"],
  ["sighnaghi", "File:Sighnaghi.jpg"],
  ["jvari", "File:Jvari_monastery.jpg"],
  ["jvari", "File:Jvari_Monastery,_Mtskheta.jpg"],
  ["batumi", "File:Batumi_Boulevard.jpg"],
  ["batumi", "File:Batumi_beach_and_boulevard.jpg"],
  ["batumi-garden", "File:Batumi_Botanical_Garden.jpg"],
  ["yerevan", "File:Republic_Square_Yerevan.jpg"],
  ["yerevan", "File:Yerevan_Republic_Square.jpg"],
  ["garni", "File:Garni_Temple.jpg"],
  ["garni", "File:Temple_of_Garni.jpg"],
  ["sevan", "File:Lake_Sevan.jpg"],
  ["sevan", "File:Sevanavank_monastery.jpg"],
  ["kotor", "File:Kotor_Montenegro.jpg"],
  ["kotor", "File:Bay_of_Kotor.jpg"],
  ["perast", "File:Our_Lady_of_the_Rocks.jpg"],
  ["perast", "File:Gospa_od_Škrpjela.jpg"],
  ["lovcen", "File:Lovcen_National_Park.jpg"],
  ["lovcen", "File:Njegoš_mausoleum.jpg"],
  ["istanbul", "File:Istanbul_panorama.jpg"],
  ["istanbul", "File:Sultanahmet_Square.jpg"],
  ["hagia", "File:Hagia_Sophia_Mars_2013.jpg"],
  ["hagia", "File:Hagia_Sophia.jpg"],
  ["colosseum", "File:Colosseum_in_Rome,_Italy_-_April_2007.jpg"],
  ["colosseum", "File:Colosseo_2020.jpg"],
  ["sagrada", "File:Sagrada_Familia_01.jpg"],
  ["sagrada", "File:Sagrada_Familia.jpg"],
  ["pyramids", "File:All_Gizah_Pyramids.jpg"],
  ["pyramids", "File:Giza-pyramids.JPG"],
  ["mosque", "File:Sheikh_Zayed_Grand_Mosque.jpg"],
  ["mosque", "File:Sheikh_Zayed_Mosque_view.jpg"],
  ["parliament", "File:Hungarian_Parliament_Building.jpg"],
  ["parliament", "File:Parliament_Budapest.jpg"],
  ["schonbrunn", "File:Schloss_Schoenbrunn_Wien_2014.jpg"],
  ["schonbrunn", "File:Schonbrunn_Palace.jpg"],
];

async function save(name, file) {
  const url = `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file.replace(/^File:/, ""))}?width=1600`;
  const res = await fetch(url, { headers: { "User-Agent": ua }, redirect: "follow" });
  if (!res.ok) return false;
  const type = res.headers.get("content-type") || "";
  if (!type.startsWith("image/")) return false;
  const input = Buffer.from(await res.arrayBuffer());
  if (input.length < 8000) return false;
  const webp = await sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: 1600, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80, effort: 4 })
    .toBuffer();
  if (webp.length < 8000) return false;
  await writeFile(path.join(outDir, `${name}.webp`), webp);
  console.log("OK", name, webp.length, file);
  return true;
}

const done = new Set();
for (const [name, file] of files) {
  if (done.has(name)) continue;
  try {
    if (await save(name, file)) done.add(name);
    else console.log("NO", name, file);
  } catch (error) {
    console.log("ERR", name, error instanceof Error ? error.message : error);
  }
}
console.log("DONE", [...done].join(","));
