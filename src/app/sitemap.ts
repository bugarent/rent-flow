import type { MetadataRoute } from "next";
import { SITE_URL, carDetailCanonicalUrl } from "@/lib/seo/config";
import { softTimeout } from "@/lib/server/soft-timeout";
import { normalizeLocationCode } from "@/lib/catalog/search-places";
import { listSeoLocations, seoLandingPath } from "@/lib/seo/location-landings";
import type { SeoLandingLocale } from "@/lib/seo/location-landing-path";

type CarSitemapRow = { id: string; updatedAt?: Date | string | null };

/** Stable lastmod for evergreen hub pages — avoid "always now" which looks spammy. */
const HUB_LASTMOD = new Date("2026-12-01T00:00:00.000Z");

/**
 * Sitemap only the strongest locales. Other landing locales stay live and linked via
 * hreflang on the page itself — submitting all 14×locations (~2.5k URLs) flooded
 * Discover/Pending without enough crawl budget.
 */
const SITEMAP_LANDING_LOCALES: readonly SeoLandingLocale[] = ["en", "ka", "ru"];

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

async function loadPublicTourSlugs(): Promise<Array<{ slug: string; updatedAt?: Date | string | null }>> {
  try {
    const { listCatalogTours } = await import("@/lib/server/tour-listings-store");
    const tours = await listCatalogTours();
    return tours
      .filter((tour) => tour.slug.trim())
      .map((tour) => ({ slug: tour.slug.trim().toLowerCase() }));
  } catch {
    return [];
  }
}

async function loadTourPlaceCodes(): Promise<string[]> {
  try {
    const { loadToursCatalog } = await import("@/lib/server/tours-page");
    const catalog = await loadToursCatalog();
    // Skip empty destination shells — they waste crawl budget in Pending.
    return catalog.places.filter((place) => place.tourCount > 0 && place.code).map((place) => place.code);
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
  const staticPaths: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }> = [
    { path: "/", changeFrequency: "daily", priority: 1 },
    { path: "/cars", changeFrequency: "hourly", priority: 0.95 },
    { path: "/locations", changeFrequency: "weekly", priority: 0.85 },
    { path: "/sitemap-html", changeFrequency: "weekly", priority: 0.8 },
    { path: "/tours", changeFrequency: "daily", priority: 0.9 },
    { path: "/about", changeFrequency: "monthly", priority: 0.7 },
    { path: "/contact", changeFrequency: "monthly", priority: 0.7 },
    { path: "/help", changeFrequency: "weekly", priority: 0.75 },
    { path: "/partnership", changeFrequency: "monthly", priority: 0.65 },
    { path: "/become-partner", changeFrequency: "monthly", priority: 0.65 },
    { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
    { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  ];

  const staticEntries: MetadataRoute.Sitemap = staticPaths.map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    lastModified: HUB_LASTMOD,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));

  const [cars, seoLocations, lastMods, tours, tourPlaces] = await Promise.all([
    softTimeout(loadApprovedCarIds(), [], 2500),
    softTimeout(listSeoLocations(), [], 12000),
    softTimeout(loadLocationLastMods(), new Map<string, Date>(), 2500),
    softTimeout(loadPublicTourSlugs(), [], 4000),
    softTimeout(loadTourPlaceCodes(), [], 4000),
  ]);

  const carEntries: MetadataRoute.Sitemap = cars.map((car) => ({
    url: carDetailCanonicalUrl(car.id),
    lastModified: car.updatedAt ? new Date(car.updatedAt) : HUB_LASTMOD,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const tourEntries: MetadataRoute.Sitemap = tours.map((tour) => ({
    url: `${SITE_URL}/tours/${encodeURIComponent(tour.slug)}`,
    lastModified: tour.updatedAt ? new Date(tour.updatedAt) : HUB_LASTMOD,
    changeFrequency: "weekly" as const,
    priority: 0.86,
  }));

  const tourPlaceEntries: MetadataRoute.Sitemap = tourPlaces.map((code) => ({
    url: `${SITE_URL}/tours/place/${encodeURIComponent(code)}`,
    lastModified: HUB_LASTMOD,
    changeFrequency: "weekly" as const,
    priority: 0.87,
  }));

  const locationEntries: MetadataRoute.Sitemap = [];
  for (const locale of SITEMAP_LANDING_LOCALES) {
    for (const loc of seoLocations) {
      const lastModified = lastMods.get(normalizeLocationCode(loc.code)) || HUB_LASTMOD;
      locationEntries.push({
        url: `${SITE_URL}${seoLandingPath(locale, loc.slug)}`,
        lastModified,
        changeFrequency: "weekly",
        // Prefer English + Georgian hubs in the crawl queue.
        priority: locale === "en" ? (loc.kind === "airport" ? 0.92 : 0.88) : locale === "ka" ? 0.9 : 0.85,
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
      lastModified: row.updatedAt ? new Date(row.updatedAt) : lastMods.get(code) || HUB_LASTMOD,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }

  const seen = new Set<string>();
  return [
    ...staticEntries,
    ...tourPlaceEntries,
    ...tourEntries,
    ...locationEntries,
    ...airportEntries,
    ...carEntries,
  ].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}
