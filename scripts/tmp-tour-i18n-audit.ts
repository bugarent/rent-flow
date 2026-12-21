import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { TOUR_UI_EXTRA } from "../src/lib/tours/tour-ui-extra";

const root = join(process.cwd(), "src");
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(name)) files.push(full);
  }
}
walk(root);

const scope = (rel: string) =>
  /tour/i.test(rel) ||
  /partner-sector-home|partner-portal-top-bar|partner-portal[\\/]/.test(rel) ||
  /partner[\\/]delivery[\\/]/.test(rel);

const str = `("(?:[^"\\\\]|\\\\.)*"|\`(?:[^\`\\\\]|\\\\.)*\`)`;
const triple = new RegExp(`([A-Za-z_.]+)\\(\\s*(?:[A-Za-z_.]+\\s*,\\s*)?${str}\\s*,\\s*${str}\\s*,\\s*${str}\\s*,?\\s*\\)`, "g");

const georgian = /[\u10A0-\u10FF]/;
const cyrillic = /[\u0400-\u04FF]/;

type Hit = { file: string; callee: string; en: string; dynamic: boolean };
const hits: Hit[] = [];
for (const file of files) {
  const rel = relative(process.cwd(), file);
  if (!scope(rel)) continue;
  const src = readFileSync(file, "utf8");
  let m: RegExpExecArray | null;
  while ((m = triple.exec(src))) {
    const [, callee, en, ka, ru] = m;
    if (!georgian.test(ka) || !cyrillic.test(ru)) continue;
    const enText = en.slice(1, -1);
    hits.push({ file: rel, callee, en: enText, dynamic: en.startsWith("`") && enText.includes("${") });
  }
}

const locales = Object.keys(TOUR_UI_EXTRA) as (keyof typeof TOUR_UI_EXTRA)[];
const byCallee = new Map<string, number>();
const uiTextFiles = new Map<string, number>();
const missing = new Map<string, { files: Set<string>; locales: string[] }>();
const dynamicHits: Hit[] = [];
for (const hit of hits) {
  byCallee.set(hit.callee, (byCallee.get(hit.callee) || 0) + 1);
  if (hit.callee === "uiText") uiTextFiles.set(hit.file, (uiTextFiles.get(hit.file) || 0) + 1);
  if (hit.dynamic) {
    dynamicHits.push(hit);
    continue;
  }
  const key = hit.en.replace(/\\"/g, '"').replace(/\\n/g, "\n");
  const lacking = locales.filter((l) => !TOUR_UI_EXTRA[l]?.[key]);
  if (lacking.length) {
    const entry = missing.get(key) || { files: new Set<string>(), locales: lacking };
    entry.files.add(`${hit.file} (${hit.callee})`);
    missing.set(key, entry);
  }
}

console.log("callees:", Object.fromEntries(byCallee));
console.log("locales in pack:", locales.join(","));
console.log("\n== uiText triples in tour scope (fall back to English for 11 locales) ==");
for (const [f, n] of uiTextFiles) console.log(n, f);
console.log("\n== dynamic template triples ==");
for (const h of dynamicHits) console.log(h.file, h.callee, h.en.slice(0, 90));
console.log("\n== keys missing in pack ==", missing.size);
for (const [k, v] of missing) console.log(`[${v.locales.length}/${locales.length}] ${k.slice(0, 110)}  <- ${[...v.files].join("; ")}`);
