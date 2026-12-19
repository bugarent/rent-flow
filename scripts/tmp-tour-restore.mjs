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
const partnerId = "cmxpsr8gq000009jnpltu1jdo";
const snapshot = JSON.parse(readFileSync(".data/tmp-tour-partner-snapshot.json", "utf8"));
const prefsSnapshot = JSON.parse(readFileSync(".data/tmp-tour-prefs-snapshot.json", "utf8"));
if (!snapshot?.id) throw new Error("missing partner snapshot");

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
await client.query(
  `UPDATE "Partner"
   SET status = $2,
       "operatingCountryIso2s" = $3::jsonb,
       "companySettings" = $4::jsonb,
       "profileModeration" = $5::jsonb,
       "unreadReapplyCount" = $6
   WHERE id = $1`,
  [
    partnerId,
    snapshot.status,
    JSON.stringify(snapshot.operatingCountryIso2s),
    JSON.stringify(snapshot.companySettings),
    JSON.stringify(snapshot.profileModeration),
    snapshot.unreadReapplyCount ?? 0,
  ],
);
const check = await client.query(
  `SELECT status, "operatingCountryIso2s", "companySettings"->'deliveryCountryIso2s' AS countries
   FROM "Partner" WHERE id = $1`,
  [partnerId],
);
await client.end();

const prefsPath = ".data/partner-delivery-prefs.json";
const prefs = JSON.parse(readFileSync(prefsPath, "utf8"));
prefs[partnerId] = prefsSnapshot;
writeFileSync(prefsPath, JSON.stringify(prefs, null, 2));

const settingsPath = ".data/partner-company-settings.json";
try {
  const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
  if (settings[partnerId] && snapshot.companySettings) {
    settings[partnerId] = snapshot.companySettings;
    writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  }
} catch {
  /* file store may be absent */
}

console.log(JSON.stringify(check.rows[0], null, 2));
console.log("prefs restored", prefsSnapshot.length);
