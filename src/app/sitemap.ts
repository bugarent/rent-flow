import type { MetadataRoute } from "next";
import { SITE_URL, carDetailCanonicalUrl } from "@/lib/seo/config";
import { softTimeout } from "@/lib/server/soft-timeout";
import { normalizeLocationCode } from "@/lib/catalog/search-places";
import {
  SEO_LANDING_LOCALES,
  listSeoLocations,
  seoLandingPath,
} from "@/lib/seo/location-landings";

type CarSitemapRow = { id: string; updatedAt?: Date | string | null };

async function loadApprovedCarIds(): Promise<CarSitemapRow[]> {
  try {
    const { prisma } = await import("@/lib/prisma");
    const rows = await prisma.car.findMany({
      where: { status: "APPROVED" },
      select: { id: true, updatedAt: true },
      take: 2000,
      orderBy: { updatedAt: "desc" },
    });
    return Array.isArray(rows) ? (rows as CarSitemapRow[]) : [];
  } catch {
    return [];
  }
}

async function loadAirportCards(): Promise<Array<{ iata: string; updatedAt?: string }>> {
  try {
    const { listHomepageAirports } = await import("@/lib/server/homepage-airports-store");
    return (await listHomepageAirports()).filter((row) => row.iata.trim());
  } catch {
    return [];
  }
}

async function loadLocationLastMods(): Promise<Map<string, Date>> {
  const map = new Map<string, Date>();
  try {
    const { getSeoCoverage } = await import("@/lib/server/seo-coverage");
    const coverage = await getSeoCoverage();
    for (const airport of coverage.airports) {
      if (!airport.updatedAt) continue;
      const at = new Date(airport.updatedAt);
      if (!Number.isNaN(at.getTime())) map.set(normalizeLocationCode(airport.iata), at);
    }
  } catch {
    /* optional */
  }
  try {
    const cards = await loadAirportCards();
    for (const row of cards) {
      const code = normalizeLocationCode(row.iata);
      if (!code || !row.updatedAt) continue;
      const at = new Date(row.updatedAt);
      if (Number.isNaN(at.getTime())) continue;
      const prev = map.get(code);
      if (!prev || at > prev) map.set(code, at);
    }
  } catch {
    /* optional */
  }
  return map;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticPaths: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }> = [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/cars", changeFrequency: "hourly", priority: 0.95 },
    { path: "/locations", changeFrequency: "weekly", priority: 0.85 },
    { path: "/tours", changeFrequency: "daily", priority: 0.9 },
    { path: "/about", changeFrequency: "monthly", priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
    { path: "/help", changeFrequency: "weekly", priority: 0.75 },
    { path: "/partnership", changeFrequency: "monthly", priority: 0.65 },
    { path: "/become-partner", changeFrequency: "monthly", priority: 0.65 },
    { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
    { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
    { path: "/register", changeFrequency: "monthly", priority: 0.4 },
  ];

  const staticEntries: MetadataRoute.Sitemap = staticPaths.map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    lastModified: now,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));

  const [cars, seoLocations, lastMods] = await Promise.all([
    softTimeout(loadApprovedCarIds(), [], 2500),
    softTimeout(listSeoLocations(), [], 12000),
    softTimeout(loadLocationLastMods(), new Map<string, Date>(), 2500),
  ]);

  const carEntries: MetadataRoute.Sitemap = cars.map((car) => ({
    url: carDetailCanonicalUrl(car.id),
    lastModified: car.updatedAt ? new Date(car.updatedAt) : now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const locationEntries: MetadataRoute.Sitemap = [];
  for (const locale of SEO_LANDING_LOCALES) {
    for (const loc of seoLocations) {
      const lastModified = lastMods.get(normalizeLocationCode(loc.code)) || now;
      locationEntries.push({
        url: `${SITE_URL}${seoLandingPath(locale, loc.slug)}`,
        lastModified,
        changeFrequency: "weekly",
        priority: loc.kind === "airport" ? 0.92 : 0.88,
      });
    }
  }

  // /airport/KUT is the same place as the English landing. Keep only places with no landing.
  const coveredCodes = new Set(seoLocations.map((loc) => normalizeLocationCode(loc.code)));
  const airports = await softTimeout(loadAirportCards(), [], 2500);
  const airportEntries: MetadataRoute.Sitemap = [];
  const seenAirport = new Set<string>();
  for (const row of airports) {
    const code = normalizeLocationCode(row.iata);
    if (!code || coveredCodes.has(code) || seenAirport.has(code)) continue;
    seenAirport.add(code);
    airportEntries.push({
      url: `${SITE_URL}/airport/${encodeURIComponent(code)}`,
      lastModified: row.updatedAt ? new Date(row.updatedAt) : lastMods.get(code) || now,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }

  const seen = new Set<string>();
  return [...staticEntries, ...locationEntries, ...airportEntries, ...carEntries].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}
