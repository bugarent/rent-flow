import { mkdirSync } from "node:fs";
import sharp from "sharp";

const src = "tmp-tour-cover-src";
const out = "tmp-tour-cover-src/crops";
mkdirSync(out, { recursive: true });

/** Portrait windows so a narrow hero column still holds the subject. */
const crops = [
  { name: "city", file: "city6.jpg", left: 180, top: 1280, width: 2040, height: 2320 },
  { name: "hike", file: "hike1.jpg", left: 860, top: 0, width: 1280, height: 1601 },
  { name: "jeep", file: "jeep1.jpg", left: 980, top: 40, width: 1320, height: 1520 },
  { name: "sea", file: "sea1.jpg", left: 360, top: 0, width: 1500, height: 1595 },
];

for (const crop of crops) {
  const img = sharp(`${src}/${crop.file}`).extract({
    left: crop.left,
    top: crop.top,
    width: crop.width,
    height: crop.height,
  });
  await img.clone().resize(720, 960, { fit: "cover" }).jpeg({ quality: 80 }).toFile(`${out}/${crop.name}.jpg`);
  const meta = await sharp(`${out}/${crop.name}.jpg`).metadata();
  console.log(crop.name, meta.width, meta.height);
}
