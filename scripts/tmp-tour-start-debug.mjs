import { readFileSync } from "node:fs";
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
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
await client.connect();
const result = await client.query(
  `SELECT status, "operatingCountryIso2s", "profileModeration", "unreadReapplyCount"
   FROM "Partner" WHERE id = $1`,
  ["cmxpsr8gq000009jnpltu1jdo"],
);
const row = result.rows[0];
const moderation = row?.profileModeration || {};
console.log(
  JSON.stringify(
    {
      status: row?.status,
      countries: row?.operatingCountryIso2s,
      unread: row?.unreadReapplyCount,
      pending: Array.isArray(moderation.pendingChanges) ? moderation.pendingChanges.length : 0,
      hasPublished: Boolean(moderation.publishedSettings),
    },
    null,
    2,
  ),
);
await client.end();
