import { readFileSync, writeFileSync } from "node:fs";
import pg from "pg";

function databaseUrl() {
  const env = readFileSync(new URL("../.env", import.meta.url), "utf8");
  const line = env.split(/\r?\n/).find((row) => row.startsWith("DATABASE_URL="));
  if (!line) throw new Error("missing database url");
  let value = line.slice("DATABASE_URL=".length).trim();
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1);
  }
  return value;
}

const pool = new pg.Pool({ connectionString: databaseUrl(), ssl: { rejectUnauthorized: false } });
const key = "bookings/tour-booking-unread.json";
const found = await pool.query('SELECT payload FROM "JsonStore" WHERE key = $1', [key]);
const payload = found.rowCount
  ? found.rows[0].payload
  : { adminIds: [], partnerIds: [], adminOpenedIds: [], partnerHandledIds: [] };
payload.adminOpenedIds = [];
if (!Array.isArray(payload.partnerHandledIds)) payload.partnerHandledIds = [];
await pool.query(
  `INSERT INTO "JsonStore" ("key", "payload", "updatedAt")
   VALUES ($1, CAST($2 AS JSONB), CURRENT_TIMESTAMP)
   ON CONFLICT ("key") DO UPDATE
   SET "payload" = EXCLUDED."payload", "updatedAt" = CURRENT_TIMESTAMP`,
  [key, JSON.stringify(payload)],
);
writeFileSync(
  new URL("../.data/bookings/tour-booking-unread.json", import.meta.url),
  JSON.stringify(payload, null, 2),
  "utf8",
);
console.log(JSON.stringify({ rows: found.rowCount, opened: payload.adminOpenedIds.length }));
await pool.end();
