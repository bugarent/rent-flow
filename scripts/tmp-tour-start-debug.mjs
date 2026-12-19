import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";

function loadEnv() {
  const raw = readFileSync(".env", "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL missing");
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
const result = await client.query(
  `SELECT id, status, "operatingCountryIso2s", "companySettings", "profileModeration", "unreadReapplyCount"
   FROM "Partner" WHERE id = $1`,
  ["cmxpsr8gq000009jnpltu1jdo"],
);
writeFileSync(".data/tmp-tour-partner-snapshot.json", JSON.stringify(result.rows[0] ?? null, null, 2));
const prefs = JSON.parse(readFileSync(".data/partner-delivery-prefs.json", "utf8"));
writeFileSync(
  ".data/tmp-tour-prefs-snapshot.json",
  JSON.stringify(prefs["cmxpsr8gq000009jnpltu1jdo"] ?? [], null, 2),
);
const row = result.rows[0];
console.log(
  JSON.stringify(
    {
      found: Boolean(row),
      status: row?.status,
      countries: row?.operatingCountryIso2s,
      unread: row?.unreadReapplyCount,
      settingsCountries: row?.companySettings?.deliveryCountryIso2s,
    },
    null,
    2,
  ),
);
await client.end();
