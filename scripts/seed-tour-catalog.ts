import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const envFile = resolve(process.cwd(), ".env");
if (existsSync(envFile)) {
  for (const raw of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

process.env.DB_CONNECT_TIMEOUT_MS ??= "20000";
process.env.DB_QUERY_TIMEOUT_MS ??= "180000";

async function main() {
  const { allDedicatedTours, dedicatedLocationOptions } = await import("../src/lib/tours/dedicated-catalog");
  const tours = allDedicatedTours();
  const locations = dedicatedLocationOptions();
  const counts = new Map<string, number>();
  const slugs = new Set<string>();
  for (const tour of tours) {
    counts.set(tour.locationId, (counts.get(tour.locationId) || 0) + 1);
    slugs.add(tour.slug);
  }
  const bad = [...counts.entries()].filter(([, count]) => count < 3 || count > 4);
  if (locations.length !== 22 || tours.length < 70 || slugs.size !== tours.length || bad.length) {
    throw new Error(
      `catalog check failed: locations=${locations.length} tours=${tours.length} unique=${slugs.size} bad=${JSON.stringify(bad)}`,
    );
  }
  const { seedDedicatedCatalog } = await import("../src/lib/server/seed-dedicated-tours");
  const seeded = await seedDedicatedCatalog();
  console.log(`[tours] locations=${locations.length} tours=${seeded.count} partner=${seeded.partnerCode} id=${seeded.partnerId}`);
  const { prisma } = await import("../src/lib/prisma");
  if (typeof prisma.$disconnect === "function") await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
