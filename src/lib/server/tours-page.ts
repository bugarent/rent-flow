import "server-only";

import { cache as reactCache } from "react";
import { findSearchPlace, isCityLocationCode, normalizeLocationCode } from "@/lib/catalog/search-places";
import { parseCarDetails } from "@/lib/cars/car-details";
import { publicListingStatusWhere, publicPartnerWhere } from "@/lib/cars/listing-visibility";
import type { DeliveryLocationView } from "@/lib/delivery/pricing";
import { partnerHasSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { parseProfileModeration } from "@/lib/partners/profile-moderation";
import type { PublicTourOffer, TourPlaceCard, ToursCatalog } from "@/lib/tours/tours-catalog";
import { readTourStory } from "@/lib/tours/tour-story";
import { toursToPublicCatalog } from "@/lib/tours/dedicated-catalog";
import { tourPlaceCoverUrl } from "@/lib/tours/tour-place-covers";
import { listCatalogTours } from "@/lib/server/tour-listings-store";
import { attachTourReviewStats } from "@/lib/server/tour-reviews-store";
import { readTourPlaceCovers } from "@/lib/server/tour-place-covers-store";
import { createTtlCache } from "@/lib/server/ttl-cache";

const cache = createTtlCache<ToursCatalog>(60_000);
const FALLBACK_IMAGE = "/images/tours/tour-hike.webp";
let catalogGeneration = 0;
let catalogInflight: Promise<ToursCatalog> | null = null;

export function clearToursPageCache() {
  catalogGeneration += 1;
  catalogInflight = null;
  cache.clear();
}

function partnerKey(raw: string | null | undefined) {
  return String(raw || "").trim().replace(/^file-partner-/, "");
}

function partnerAliases(partnerId: string) {
  const bare = partnerKey(partnerId);
  return [...new Set([partnerId.trim(), bare, bare ? `file-partner-${bare}` : ""].filter(Boolean))];
}

function codeKey(raw: string | null | undefined) {
  return normalizeLocationCode(raw || "").toUpperCase();
}

function locationKeys(loc: DeliveryLocationView) {
  const keys = new Set<string>();
  for (const raw of [loc.id, loc.iata, loc.airportId]) {
    const key = codeKey(raw);
    if (key) keys.add(key);
  }
  const place = findSearchPlace(loc.iata);
  if (place?.code) keys.add(codeKey(place.code));
  return [...keys];
}

function expandCode(raw: string, locations: DeliveryLocationView[]) {
  const keys = new Set<string>();
  const norm = codeKey(raw);
  if (norm) keys.add(norm);
  const place = findSearchPlace(raw);
  if (place?.code) keys.add(codeKey(place.code));
  for (const loc of locations) {
    const locKeys = locationKeys(loc);
    if (locKeys.some((key) => keys.has(key))) {
      for (const key of locKeys) keys.add(key);
      break;
    }
  }
  return [...keys];
}

type TourRow = {
  id: string;
  partnerId: string;
  title: string;
  description: string;
  imageUrl: string;
  priceFromEur: number | null;
  deliveryLocationIds: string[];
};

function tourFromRow(row: TourRow, placeCodes: string[]): PublicTourOffer | null {
  const details = parseCarDetails(row.description);
  const story = readTourStory(details, row.title);
  if (!story?.title) return null;
  const price =
    typeof row.priceFromEur === "number" && Number.isFinite(row.priceFromEur) && row.priceFromEur > 0
      ? row.priceFromEur
      : null;
  return {
    id: row.id,
    slug: row.id,
    title: story.title,
    summary: story.summary,
    dayCount: story.dayCount,
    durationLabel: story.dayCount === 1 ? "1 day" : `${story.dayCount} days`,
    imageUrl: row.imageUrl || FALLBACK_IMAGE,
    priceFromEur: story.pricePerPersonEur ?? price,
    priceEur: story.pricePerPersonEur ?? price ?? undefined,
    pricePerPerson: true,
    groupSize: story.groupSize,
    minPeople: story.minPeople,
    placeCodes,
  };
}

async function loadTourRows(): Promise<TourRow[]> {
  const rows: TourRow[] = [];
  const seen = new Set<string>();
  try {
    const { prisma } = await import("@/lib/prisma");
    const cars = await prisma.car.findMany({
      where: {
        ...publicListingStatusWhere,
        partner: publicPartnerWhere,
        OR: [
          { description: { contains: '"listingKind":"tour"' } },
          { description: { contains: '"tourTitle":' } },
        ],
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        partnerId: true,
        title: true,
        description: true,
        dailyRateEur: true,
        photos: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
        deliveryPrices: { select: { deliveryLocationId: true } },
      },
    });
    for (const car of cars) {
      seen.add(car.id);
      rows.push({
        id: car.id,
        partnerId: car.partnerId,
        title: car.title,
        description: car.description,
        imageUrl: car.photos[0]?.url || "",
        priceFromEur: Number(car.dailyRateEur),
        deliveryLocationIds: car.deliveryPrices.map((price) => price.deliveryLocationId),
      });
    }
  } catch (error) {
    console.warn("[tours-page] database tours unavailable", error);
  }

  try {
    const { isPublicFileCar, listFileCars } = await import("@/lib/server/partner-cars-store");
    for (const car of await listFileCars()) {
      if (!isPublicFileCar(car) || seen.has(car.id)) continue;
      rows.push({
        id: car.id,
        partnerId: car.partnerId,
        title: car.title || car.make,
        description: car.description || "",
        imageUrl: Array.isArray(car.photos) ? String(car.photos[0] || "") : "",
        priceFromEur: Number(car.dailyRateEur),
        deliveryLocationIds: (car.deliveryPrices || []).map((price) => price.deliveryLocationId),
      });
    }
  } catch (error) {
    console.warn("[tours-page] file tours unavailable", error);
  }
  return rows;
}

async function tourSectorByPartner(partnerIds: string[]) {
  const flags = new Map<string, boolean>();
  const wanted = new Set(partnerIds.map(partnerKey));
  try {
    const { prisma } = await import("@/lib/prisma");
    const partners = await prisma.partner.findMany({
      where: { status: { in: ["APPROVED", "PENDING_REMODERATION"] } },
      select: { id: true, status: true, companySettings: true, profileModeration: true },
    });
    for (const partner of partners) {
      const key = partnerKey(partner.id);
      if (!wanted.has(key)) continue;
      let settings = parseCompanySettings(partner.companySettings);
      if (partner.status === "PENDING_REMODERATION") {
        const published = parseProfileModeration(partner.profileModeration).publishedSettings;
        if (published) settings = published;
      }
      flags.set(key, partnerHasSector(settings?.businessSectors, "tour"));
    }
  } catch (error) {
    console.warn("[tours-page] partner sectors unavailable", error);
  }

  try {
    const { readCompanySettingsFile } = await import("@/lib/server/partner-company-settings-store");
    for (const id of partnerIds) {
      const key = partnerKey(id);
      if (flags.has(key)) continue;
      const file = await readCompanySettingsFile(id);
      flags.set(key, partnerHasSector(file?.businessSectors, "tour"));
    }
  } catch (error) {
    console.warn("[tours-page] file partner sectors unavailable", error);
  }
  return flags;
}

async function loadToursCatalogUncached(): Promise<ToursCatalog> {
  const { listDeliveryLocations } = await import("@/lib/server/delivery-locations");
  const { approvedPartnerPlaceGroups } = await import("@/lib/server/partner-search-coverage");
  const { readPartnerDeliveryPrefsMap } = await import("@/lib/server/partner-delivery-prefs-store");
  const { claimedTourListingKeys } = await import("@/lib/server/tour-car-listings");
  const { getPublicCountryCovers } = await import("@/lib/server/country-covers-store");
  const [locations, groups, rows, dedicatedTours, claimed, countryCovers, tourCovers] = await Promise.all([
    listDeliveryLocations({ activeOnly: true }),
    approvedPartnerPlaceGroups(),
    loadTourRows(),
    listCatalogTours(),
    claimedTourListingKeys(),
    getPublicCountryCovers().catch(() => ({})),
    readTourPlaceCovers().catch(() => ({})),
  ]);

  const tourRows = rows.filter((row) => Boolean(readTourStory(parseCarDetails(row.description), row.title)?.title));
  const tourPartners = new Set(tourRows.map((row) => partnerKey(row.partnerId)));
  const sectors = await tourSectorByPartner(groups.map((group) => group.partnerId));
  const activeGroups = groups.filter((group) => {
    const key = partnerKey(group.partnerId);
    return sectors.get(key) === true || tourPartners.has(key);
  });

  let prefsByPartner = new Map<string, Array<{ deliveryLocationId: string; enabled: boolean }>>();
  try {
    prefsByPartner = await readPartnerDeliveryPrefsMap(
      activeGroups.flatMap((group) => partnerAliases(group.partnerId)),
    );
  } catch (error) {
    console.warn("[tours-page] delivery prefs unavailable", error);
  }

  const offeredByPartner = new Map<string, Set<string>>();
  for (const group of activeGroups) {
    const key = partnerKey(group.partnerId);
    const listed = new Set(group.codes.flatMap((code) => expandCode(code, locations)));
    const prefs =
      partnerAliases(group.partnerId)
        .map((id) => prefsByPartner.get(id))
        .find((list) => list && list.length) ?? [];
    const offered = new Set<string>();
    if (prefs.length) {
      for (const pref of prefs) {
        if (pref.enabled === false) continue;
        const keys = expandCode(pref.deliveryLocationId, locations);
        if (!listed.size || keys.some((item) => listed.has(item))) {
          for (const item of keys) offered.add(item);
        }
      }
    } else {
      for (const item of listed) offered.add(item);
    }
    offeredByPartner.set(key, offered);
  }

  const tours: PublicTourOffer[] = [];
  const listingPartnerByOffer = new Map<string, string>();
  for (const row of tourRows) {
    const key = partnerKey(row.partnerId);
    const codes = new Set<string>(offeredByPartner.get(key) ?? []);
    for (const id of row.deliveryLocationIds) {
      for (const item of expandCode(id, locations)) codes.add(item);
    }
    const offer = tourFromRow(row, [...codes]);
    if (offer) {
      listingPartnerByOffer.set(offer.id, row.partnerId);
      tours.push(offer);
    }
  }

  const openCarTours = tours.filter((tour) => !claimed.has(tour.id) && !claimed.has(tour.slug || ""));

  const covers = new Map(
    Object.entries(countryCovers).map(([iso, cover]) => [iso.toUpperCase(), cover.mobileWebp || cover.webp]),
  );

  const places: TourPlaceCard[] = [];
  for (const loc of locations) {
    if (!loc.isActive) continue;
    const keys = locationKeys(loc);
    const offeredHere = [...offeredByPartner.values()].some((set) => keys.some((key) => set.has(key)));
    const toursHere = openCarTours.filter((tour) => tour.placeCodes.some((code) => keys.includes(code)));
    if (!offeredHere && toursHere.length === 0) continue;
    const place = findSearchPlace(loc.iata);
    const code = codeKey(place?.code || loc.iata || loc.id);
    if (!code || places.some((item) => item.code === code)) continue;
    const iso = String(loc.countryIso2 || place?.countryIso2 || "").toUpperCase();
    const kind = loc.kind ?? place?.kind ?? (isCityLocationCode(code) ? "city" : "airport");
    places.push({
      code,
      label: place?.label || loc.label,
      country: loc.country,
      countryIso2: iso,
      kind: kind === "city" ? "city" : "airport",
      imageUrl: covers.get(iso) || FALLBACK_IMAGE,
      tourCount: toursHere.length,
      keys,
    });
  }

  places.sort((a, b) => b.tourCount - a.tourCount || a.label.localeCompare(b.label));
  const dedicated = toursToPublicCatalog(dedicatedTours);
  const catalogIds = new Set(
    dedicated.tours.flatMap((tour) => [tour.id, tour.slug || ""].filter(Boolean)),
  );
  const visibleCarTours = openCarTours.filter((tour) => !catalogIds.has(tour.id) && !catalogIds.has(tour.slug || ""));
  for (const place of dedicated.places) {
    const custom = tourPlaceCoverUrl(place.keys, tourCovers);
    if (custom) place.imageUrl = custom;
  }
  const mergedPlaces = [...dedicated.places];
  for (const place of places) {
    if (mergedPlaces.some((item) => item.code === place.code || item.keys.some((key) => place.keys.includes(key)))) {
      continue;
    }
    mergedPlaces.push(place);
  }
  const catalogTours = [...dedicated.tours, ...visibleCarTours];
  try {
    await Promise.race([
      attachTourStartPrices(catalogTours, mergedPlaces, locations, listingPartnerByOffer, dedicatedTours),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error("start price timeout")), 2500);
      }),
    ]);
  } catch (error) {
    console.warn("[tours-page] start prices skipped", error);
  }
  return attachTourReviewStats({ places: mergedPlaces, tours: catalogTours });
}

async function attachTourStartPrices(
  offers: PublicTourOffer[],
  places: TourPlaceCard[],
  locations: DeliveryLocationView[],
  listingPartnerByOffer: Map<string, string>,
  dedicated: Awaited<ReturnType<typeof listCatalogTours>>,
) {
  const { startPriceEurForPlace, partnerIdsForTours } = await import(
    "@/lib/server/tour-start-prices"
  );
  const { readPartnerDeliveryPrefsMap } = await import("@/lib/server/partner-delivery-prefs-store");

  const partnerBySlug = await partnerIdsForTours(dedicated);
  const partnerByOffer = new Map<string, string>();

  for (const offer of offers) {
    if (offer.slug) {
      const partnerId = partnerBySlug.get(offer.slug) || "";
      if (partnerId) partnerByOffer.set(offer.id, partnerId);
      continue;
    }
    const rowPartner = listingPartnerByOffer.get(offer.id);
    if (rowPartner) partnerByOffer.set(offer.id, rowPartner);
  }

  const partnerIds = [...new Set([...partnerByOffer.values()].filter(Boolean))];
  let prefsByPartner = new Map<string, Array<{ deliveryLocationId: string; enabled: boolean; priceEur: number }>>();
  try {
    prefsByPartner = await readPartnerDeliveryPrefsMap(partnerIds);
  } catch (error) {
    console.warn("[tours-page] start prices unavailable", error);
    return;
  }

  for (const offer of offers) {
    const partnerId = partnerByOffer.get(offer.id);
    if (!partnerId) continue;
    const prefs = prefsByPartner.get(partnerId) ?? [];
    if (!prefs.length) continue;
    const prices: Record<string, number> = {};
    for (const place of places) {
      const matchesTour = offer.placeCodes.some((code) => place.keys.includes(code) || place.code === code);
      if (!matchesTour) continue;
      const keys = [...place.keys, place.code, place.label];
      const price = startPriceEurForPlace(prefs, locations, keys);
      if (price > 0) {
        prices[place.code] = price;
        for (const key of place.keys) prices[key] = price;
      }
    }
    if (Object.keys(prices).length) offer.startPricesEur = prices;
  }
}

/** Saved photos included. A stock stand-in would leave the cards on the old picture. */
async function loadToursCatalogNow(): Promise<ToursCatalog> {
  const hit = cache.get();
  if (hit) return hit;
  if (catalogInflight) return catalogInflight;
  const generation = catalogGeneration;
  catalogInflight = loadToursCatalogUncached()
    .then((catalog) => {
      if (generation === catalogGeneration) cache.set(catalog);
      return catalog;
    })
    .catch((error) => {
      console.warn("[tours-page] load failed", error);
      return cache.peek() ?? { places: [], tours: [] };
    })
    .finally(() => {
      if (generation === catalogGeneration) catalogInflight = null;
    });
  return catalogInflight;
}

export const loadToursCatalog = reactCache(loadToursCatalogNow);
