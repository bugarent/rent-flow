/**
 * Permanently delete hotel-direction partner records (DB + JsonStore).
 *
 * - Hotel-only partners: delete partner + related cars/photos + JsonStore slices
 * - Mixed / leftover: strip "hotel" from businessSectors and clear hotelSequentialNumber
 *
 * Usage: node --env-file=.env scripts/purge-hotel-partners.mjs [--apply]
 */
import pg from "pg";

const APPLY = process.argv.includes("--apply");
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL missing");
  process.exit(1);
}

const pool = new pg.Pool({
  connectionString: databaseUrl.replace(/([?&])sslmode=[^&]*/gi, "$1").replace(/[?&]$/, ""),
  ssl: { rejectUnauthorized: false },
});

function asObj(raw) {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? raw : {};
}

function sectorsOf(settings) {
  const s = asObj(settings);
  return Array.isArray(s.businessSectors)
    ? s.businessSectors.map((x) => String(x || "").trim().toLowerCase()).filter(Boolean)
    : [];
}

function hotelNumOf(settings) {
  const s = asObj(settings);
  const n = Number(s.hotelSequentialNumber);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : null;
}

function hasHotelSector(settings) {
  return sectorsOf(settings).includes("hotel");
}

function isHotelOnly(settings) {
  const sectors = sectorsOf(settings);
  return sectors.includes("hotel") && !sectors.includes("fleet") && !sectors.includes("tour");
}

function needsHotelStrip(settings) {
  return hasHotelSector(settings) || hotelNumOf(settings) != null;
}

function stripHotel(settings) {
  const base = { ...asObj(settings) };
  const nextSectors = sectorsOf(base).filter((s) => s !== "hotel");
  base.businessSectors = nextSectors;
  base.hotelSequentialNumber = null;
  return base;
}

async function readJsonStore(client, key) {
  const { rows } = await client.query(`SELECT payload FROM "JsonStore" WHERE key = $1`, [key]);
  if (!rows[0]) return null;
  return rows[0].payload;
}

async function writeJsonStore(client, key, value) {
  await client.query(
    `INSERT INTO "JsonStore" (key, payload, "updatedAt")
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET payload = EXCLUDED.payload, "updatedAt" = NOW()`,
    [key, JSON.stringify(value)],
  );
}

async function deletePartnerCascade(client, partnerId) {
  const { rows: cars } = await client.query(`SELECT id FROM "Car" WHERE "partnerId" = $1`, [partnerId]);
  const carIds = cars.map((c) => c.id);
  // Partner row cascades cars/photos/airports/reviews in the current schema.
  await client.query(`DELETE FROM "Partner" WHERE id = $1`, [partnerId]);
  return carIds.length;
}

function removePartnerKeys(doc, ids) {
  if (!doc || typeof doc !== "object") return { doc, removed: 0 };
  let removed = 0;
  if (Array.isArray(doc.partners)) {
    const before = doc.partners.length;
    doc.partners = doc.partners.filter((p) => !ids.has(String(p.id || "")));
    removed += before - doc.partners.length;
    return { doc, removed };
  }
  if (Array.isArray(doc.cars)) {
    const before = doc.cars.length;
    doc.cars = doc.cars.filter((c) => !ids.has(String(c.partnerId || "")));
    removed += before - doc.cars.length;
  }
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(doc, id)) {
      delete doc[id];
      removed += 1;
    }
  }
  if (doc.byPartner && typeof doc.byPartner === "object") {
    for (const id of ids) {
      if (Object.prototype.hasOwnProperty.call(doc.byPartner, id)) {
        delete doc.byPartner[id];
        removed += 1;
      }
    }
  }
  return { doc, removed };
}

async function main() {
  const client = await pool.connect();
  const report = {
    dryRun: !APPLY,
    dbDelete: [],
    dbStrip: [],
    settingsDelete: [],
    settingsStrip: [],
    fileAppsDelete: [],
    fileAppsStrip: [],
    otherStoresCleaned: [],
    carsDeleted: 0,
  };

  try {
    if (APPLY) await client.query("BEGIN");

    const { rows: partners } = await client.query(`
      SELECT p.id, p."companyName", p."sequentialNumber", p.status::text AS status, p."companySettings",
             (SELECT COUNT(*)::int FROM "Car" c WHERE c."partnerId" = p.id) AS cars
      FROM "Partner" p
    `);

    const deleteIds = new Set();

    for (const row of partners) {
      if (!needsHotelStrip(row.companySettings) && !hasHotelSector(row.companySettings)) continue;
      if (!needsHotelStrip(row.companySettings)) continue;
      const entry = {
        id: row.id,
        name: row.companyName,
        seq: row.sequentialNumber,
        status: row.status,
        sectors: sectorsOf(row.companySettings),
        hotelNum: hotelNumOf(row.companySettings),
        cars: row.cars,
      };
      if (isHotelOnly(row.companySettings)) {
        report.dbDelete.push(entry);
        deleteIds.add(row.id);
        if (APPLY) report.carsDeleted += await deletePartnerCascade(client, row.id);
        continue;
      }
      if (needsHotelStrip(row.companySettings)) {
        report.dbStrip.push(entry);
        if (APPLY) {
          await client.query(`UPDATE "Partner" SET "companySettings" = $2::jsonb WHERE id = $1`, [
            row.id,
            JSON.stringify(stripHotel(row.companySettings)),
          ]);
        }
      }
    }

    // partner-company-settings.json — map of partnerId → settings
    const settingsRaw = await readJsonStore(client, "partner-company-settings.json");
    const settingsDoc = asObj(settingsRaw);
    for (const [id, settings] of Object.entries(settingsDoc)) {
      if (id === "updatedAt" || id === "version") continue;
      if (!needsHotelStrip(settings) && !hasHotelSector(settings)) continue;
      const entry = {
        id,
        sectors: sectorsOf(settings),
        hotelNum: hotelNumOf(settings),
      };
      if (isHotelOnly(settings)) {
        report.settingsDelete.push(entry);
        deleteIds.add(id);
        if (APPLY) delete settingsDoc[id];
        continue;
      }
      if (needsHotelStrip(settings)) {
        report.settingsStrip.push(entry);
        if (APPLY) settingsDoc[id] = stripHotel(settings);
      }
    }
    if (APPLY && (report.settingsDelete.length || report.settingsStrip.length)) {
      await writeJsonStore(client, "partner-company-settings.json", settingsDoc);
    }

    // partner-applications.json
    const appsRaw = await readJsonStore(client, "partner-applications.json");
    const appsDoc = asObj(appsRaw);
    if (Array.isArray(appsDoc.partners)) {
      const keep = [];
      for (const p of appsDoc.partners) {
        let settingsObj = asObj(p.companySettings);
        if (Array.isArray(p.businessSectors)) {
          settingsObj = { ...settingsObj, businessSectors: p.businessSectors };
        }
        const msgs = Array.isArray(p.applicationMessages) ? p.applicationMessages : [];
        for (const msg of msgs) {
          const snap = msg?.snapshot;
          if (Array.isArray(snap?.businessSectors) && snap.businessSectors.map(String).includes("hotel")) {
            settingsObj = {
              ...settingsObj,
              businessSectors: [
                ...new Set([...sectorsOf(settingsObj), ...snap.businessSectors.map((x) => String(x).toLowerCase())]),
              ],
            };
          }
        }
        if (!needsHotelStrip(settingsObj) && !hasHotelSector(settingsObj) && !deleteIds.has(String(p.id || ""))) {
          keep.push(p);
          continue;
        }
        const entry = {
          id: p.id,
          name: p.companyName || p.contactName || p.email,
          sectors: sectorsOf(settingsObj),
          hotelNum: hotelNumOf(settingsObj),
          status: p.status,
        };
        if (isHotelOnly(settingsObj) || deleteIds.has(String(p.id || ""))) {
          report.fileAppsDelete.push(entry);
          deleteIds.add(String(p.id || ""));
          continue;
        }
        if (needsHotelStrip(settingsObj)) {
          report.fileAppsStrip.push(entry);
          const next = stripHotel(settingsObj);
          keep.push({ ...p, companySettings: next, businessSectors: next.businessSectors });
        } else {
          keep.push(p);
        }
      }
      if (APPLY && (report.fileAppsDelete.length || report.fileAppsStrip.length)) {
        appsDoc.partners = keep;
        appsDoc.updatedAt = new Date().toISOString();
        await writeJsonStore(client, "partner-applications.json", appsDoc);
      }
    }

    // Wipe deleted ids from other partner JsonStores
    const otherKeys = [
      "partner-credentials.json",
      "partner-cars.json",
      "partner-delivery-prefs.json",
      "partner-extras-prefs.json",
      "partner-profile-moderation.json",
      "partner-cross-border-routes.json",
    ];
    for (const key of otherKeys) {
      const raw = await readJsonStore(client, key);
      if (raw == null) continue;
      const { doc, removed } = removePartnerKeys(asObj(raw), deleteIds);
      if (removed) {
        report.otherStoresCleaned.push({ key, removed });
        if (APPLY) await writeJsonStore(client, key, doc);
      }
    }

    if (APPLY) {
      try {
        await client.query(`DELETE FROM "IdSequence" WHERE key = $1`, ["hotel-partner"]);
      } catch {
        /* optional */
      }
      await client.query("COMMIT");
    }

    console.log(JSON.stringify(report, null, 2));
    console.log(APPLY ? "\nApplied." : "\nDry-run only. Re-run with --apply to delete/strip.");
  } catch (error) {
    if (APPLY) await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
