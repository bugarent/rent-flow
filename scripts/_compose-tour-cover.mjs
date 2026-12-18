import { mkdirSync } from "node:fs";
import sharp from "sharp";

const src = "tmp-tour-cover-src";
const outDir = "public/images/tours";
mkdirSync(outDir, { recursive: true });

/** 3:4 windows. Subject sits in the middle so a narrow column still shows it. */
const crops = [
  { name: "city", file: "city6.jpg", left: 200, top: 900, width: 2000, height: 2667 },
  { name: "hike", file: "hike1.jpg", left: 980, top: 0, width: 1200, height: 1600 },
  { name: "jeep", file: "jeep1.jpg", left: 1050, top: 0, width: 1200, height: 1600 },
  { name: "sea", file: "sea1.jpg", left: 480, top: 0, width: 1196, height: 1595 },
];

const panels = [];
for (const crop of crops) {
  const base = sharp(`${src}/${crop.file}`)
    .extract({ left: crop.left, top: crop.top, width: crop.width, height: crop.height })
    .resize(960, 1280, { fit: "cover", position: "centre" });
  const buf = await base.png().toBuffer();
  panels.push(buf);
  await sharp(buf).webp({ quality: 74, effort: 5 }).toFile(`${outDir}/cover-${crop.name}.webp`);
  await sharp(buf).avif({ quality: 46, effort: 5, chromaSubsampling: "4:4:4" }).toFile(`${outDir}/cover-${crop.name}.avif`);
  const webp = await sharp(`${outDir}/cover-${crop.name}.webp`).metadata();
  const avif = await sharp(`${outDir}/cover-${crop.name}.avif`).metadata();
  console.log(crop.name, "webp", webp.size, "avif", avif.size);
}

const gap = 6;
const slotW = 480;
const slotH = 640;
const width = slotW * 4 + gap * 3;
const height = slotH;
const composites = [];
for (let index = 0; index < panels.length; index += 1) {
  composites.push({
    input: await sharp(panels[index]).resize(slotW, slotH, { fit: "cover", position: "centre" }).toBuffer(),
    left: index * (slotW + gap),
    top: 0,
  });
}
const banner = await sharp({
  create: { width, height, channels: 3, background: "#ffffff" },
})
  .composite(composites)
  .png()
  .toBuffer();

await sharp(banner).webp({ quality: 74, effort: 5 }).toFile(`${outDir}/tour-cover.webp`);
await sharp(banner).avif({ quality: 46, effort: 5, chromaSubsampling: "4:4:4" }).toFile(`${outDir}/tour-cover.avif`);
await sharp(banner).resize(960, 320, { fit: "cover" }).webp({ quality: 72, effort: 5 }).toFile(`${outDir}/tour-cover-sm.webp`);
await sharp(banner).resize(960, 320, { fit: "cover" }).avif({ quality: 44, effort: 5 }).toFile(`${outDir}/tour-cover-sm.avif`);
for (const file of ["tour-cover.webp", "tour-cover.avif", "tour-cover-sm.webp", "tour-cover-sm.avif"]) {
  const meta = await sharp(`${outDir}/${file}`).metadata();
  console.log(file, meta.width, meta.height, meta.size);
}
