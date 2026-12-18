import { readdirSync, statSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const dir = path.resolve("public/images/tours/places");
for (const name of readdirSync(dir)) {
  if (!name.endsWith(".webp")) continue;
  const file = path.join(dir, name);
  const before = statSync(file).size;
  if (before < 170000) {
    console.log("ok", name, before);
    continue;
  }
  const buf = await sharp(file)
    .resize({ width: 1400, height: 1050, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72, effort: 5 })
    .toBuffer();
  const tmp = file + ".tmp";
  writeFileSync(tmp, buf);
  try {
    unlinkSync(file);
    renameSync(tmp, file);
    console.log("shrink", name, before, "->", buf.length);
  } catch (error) {
    console.log("locked", name, before, error instanceof Error ? error.message : error);
  }
}
