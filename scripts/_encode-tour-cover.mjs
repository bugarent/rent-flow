import sharp from "sharp";
import { statSync } from "node:fs";

const src =
  "C:/Users/User/.cursor/projects/d-rentairportcars-com/assets/0-02-05-3e40006696359a45d17e17158e2a203862f92ce993-ca54454c-3fde-4333-8b47-68d46967a26e.jpg";
const dir = "public/images/tours";
const fitted = await sharp(src, { failOn: "none" })
  .rotate()
  .resize({ width: 1024, height: 576, fit: "cover" })
  .toBuffer();
const stripH = 210;
const strip = await sharp(fitted).extract({ left: 0, top: 0, width: 1024, height: stripH }).blur(22).png().toBuffer();
const fade = Buffer.from(`<svg width="1024" height="${stripH}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="f" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff" stop-opacity="1"/>
      <stop offset="72%" stop-color="#fff" stop-opacity="1"/>
      <stop offset="100%" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="${stripH}" fill="url(#f)"/>
</svg>`);
const fadedStrip = await sharp(strip).composite([{ input: fade, blend: "dest-in" }]).png().toBuffer();
const veil = Buffer.from(`<svg width="1024" height="576" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#06142f" stop-opacity="0.55"/>
      <stop offset="48%" stop-color="#06142f" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#06142f" stop-opacity="0.22"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="576" fill="url(#g)"/>
</svg>`);
const png = await sharp(fitted)
  .composite([
    { input: fadedStrip, top: 0, left: 0 },
    { input: veil },
  ])
  .png()
  .toBuffer();

const jobs = [
  ["tour-cover.webp", 1024, "webp", { quality: 76, effort: 5 }],
  ["tour-cover.avif", 1024, "avif", { quality: 48, effort: 4 }],
  ["tour-cover-sm.webp", 768, "webp", { quality: 74, effort: 5 }],
  ["tour-cover-sm.avif", 768, "avif", { quality: 46, effort: 4 }],
];

for (const [name, width, format, opts] of jobs) {
  let img = sharp(png).resize({ width, withoutEnlargement: true });
  img = format === "webp" ? img.webp(opts) : img.avif(opts);
  const file = `${dir}/${name}`;
  await img.toFile(file);
  console.log(name, statSync(file).size);
}
