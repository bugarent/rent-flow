import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function extractObjectKeys(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start < 0) throw new Error("missing " + startMarker);
  const from = source.indexOf("{", start);
  let depth = 0;
  let end = from;
  for (let i = from; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = source.slice(from, end + 1);
  const keys = new Set();
  const re = /(?:^|\n)\s*(?:(?:"((?:\\.|[^"\\])*)")|([A-Za-z][A-Za-z0-9_]*))\s*:/g;
  let match;
  while ((match = re.exec(body))) keys.add((match[1] || match[2] || "").replace(/\\"/g, '"'));
  return keys;
}

const extra = fs.readFileSync(path.join(root, "src/lib/tours/tour-ui-extra.ts"), "utf8");
const west = fs.readFileSync(path.join(root, "src/lib/tours/tour-ui-extra-west.ts"), "utf8");
const south = fs.readFileSync(path.join(root, "src/lib/tours/tour-ui-extra-south.ts"), "utf8");
const east = fs.readFileSync(path.join(root, "src/lib/tours/tour-ui-extra-east.ts"), "utf8");

const packs = {
  de: extractObjectKeys(extra, "const TOUR_UI_DE"),
  es: extractObjectKeys(west, "es:"),
  fr: extractObjectKeys(west, "fr:"),
  it: extractObjectKeys(south, "it:"),
  nl: extractObjectKeys(south, "nl:"),
  pl: extractObjectKeys(south, "pl:"),
  tr: extractObjectKeys(east, "tr:"),
  ar: extractObjectKeys(east, "ar:"),
  zh: extractObjectKeys(east, "zh:"),
  ko: extractObjectKeys(east, "ko:"),
  th: extractObjectKeys(east, "th:"),
};

const de = packs.de;
for (const [locale, keys] of Object.entries(packs)) {
  const missing = [...de].filter((key) => !keys.has(key));
  const extraKeys = [...keys].filter((key) => !de.has(key));
  console.log(locale, "keys", keys.size, "missing", missing.length, "extra", extraKeys.length);
  for (const key of missing.slice(0, 20)) console.log("  missing", locale, JSON.stringify(key));
}
