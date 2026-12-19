import "server-only";

import { findSearchPlace, parseCityLocationCode, placeSlug } from "@/lib/catalog/search-places";
import type { DeliveryLocationView } from "@/lib/delivery/pricing";
import { formatTourCode } from "@/lib/ids";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { TOUR_PARTNER_CODE } from "@/lib/tours/dedicated-catalog";

function addToken(into: Set<string>, raw: string | null | undefined) {
  const value = String(raw || "").trim();
  if (!value) return;
  into.add(value.toUpperCase());
  into.add(value.toLowerCase());
  const city = parseCityLocationCode(value);
  if (city?.slug) into.add(city.slug);
  const slug = placeSlug(value);
  if (slug) into.add(slug);
  const place = findSearchPlace(value);
  if (place) {
    into.add(place.code.toUpperCase());
    if (place.cityName) into.add(placeSlug(place.cityName));
  }
}

export function tourPlaceTokens(keys: string[]) {
  const tokens = new Set<string>();
  for (const key of keys) addToken(tokens, key);
  return tokens;
}

function locationTokens(loc: DeliveryLocationView) {
  const tokens = new Set<string>();
  addToken(tokens, loc.id);
  addToken(tokens, loc.iata);
  addToken(tokens, loc.airportId);
  addToken(tokens, loc.label);
  addToken(tokens, loc.cityName);
  return tokens;
}

function tokensOverlap(a: Set<string>, b: Set<string>) {
  for (const token of a) {
    if (b.has(token)) return true;
  }
  return false;
}

function matchScore(placeTokens: Set<string>, loc: DeliveryLocationView) {
  const locTokens = locationTokens(loc);
  if (!tokensOverlap(placeTokens, locTokens)) return 0;
  const cityish = loc.kind === "city" || Boolean(parseCityLocationCode(loc.iata || loc.id));
  return cityish ? 2 : 1;
}

/** Enabled start/transfer fee for the selected place, in EUR. */
export function startPriceEurForPlace(
  prefs: Array<{ deliveryLocationId: string; enabled: boolean; priceEur: number }>,
  locations: DeliveryLocationView[],
  placeKeys: string[],
) {
  const wanted = tourPlaceTokens(placeKeys);
  if (!wanted.size) return 0;
  const byId = new Map(locations.map((loc) => [loc.id, loc]));
  let best = 0;
  let bestScore = 0;
  for (const pref of prefs) {
    if (pref.enabled === false) continue;
    const price = Number(pref.priceEur);
    if (!Number.isFinite(price) || price <= 0) continue;
    const loc = byId.get(pref.deliveryLocationId);
    const score = loc
      ? matchScore(wanted, loc)
      : tokensOverlap(wanted, tourPlaceTokens([pref.deliveryLocationId]))
        ? 1
        : 0;
    if (score > bestScore) {
      bestScore = score;
      best = Math.round(price * 100) / 100;
    }
  }
  return best;
}

export function dedicatedTourPlaceKeys(tour: Pick<DedicatedTour, "locationId" | "locationName" | "countryIso2">) {
  const keys = [tour.locationId, tour.locationName, tour.locationId.toUpperCase()];
  if (tour.countryIso2 && tour.locationId) {
    keys.push(`CITY-${tour.countryIso2.toUpperCase()}-${tour.locationId.toLowerCase()}`);
  }
  return keys.filter(Boolean);
}

async function partnerIdsByTourCode() {
  const map = new Map<string, string>();
  try {
    const { prisma } = await import("@/lib/prisma");
    const partners = await prisma.partner.findMany({
      select: { id: true, companySettings: true },
    });
    for (const partner of partners) {
      const settings = parseCompanySettings(partner.companySettings);
      const code = formatTourCode(settings.tourSequentialNumber);
      if (code) map.set(code, partner.id);
    }
  } catch (error) {
    console.warn("[tour-start-prices] partner lookup failed", error);
  }
  return map;
}

export async function partnerIdsForTours(tours: Array<Pick<DedicatedTour, "slug" | "partnerCode">>) {
  const bySlug = new Map<string, string>();
  const codes = await partnerIdsByTourCode();
  try {
    const { prisma } = await import("@/lib/prisma");
    const { ensureTourTables } = await import("@/lib/server/tour-tables");
    await ensureTourTables();
    const rows = await prisma.tourListing.findMany({
      where: { slug: { in: tours.map((tour) => tour.slug).filter(Boolean) } },
      select: { slug: true, partnerId: true },
    });
    for (const row of rows) {
      if (row.partnerId) bySlug.set(row.slug, row.partnerId);
    }
  } catch (error) {
    console.warn("[tour-start-prices] listing partners unavailable", error);
  }
  for (const tour of tours) {
    if (bySlug.has(tour.slug)) continue;
    const partnerId = codes.get(tour.partnerCode || TOUR_PARTNER_CODE) || "";
    if (partnerId) bySlug.set(tour.slug, partnerId);
  }
  return bySlug;
}

export async function partnerIdForTour(tour: Pick<DedicatedTour, "slug" | "partnerCode">) {
  const map = await partnerIdsForTours([tour]);
  return map.get(tour.slug) || "";
}

export async function tourStartPriceEurForTour(
  tour: Pick<DedicatedTour, "slug" | "partnerCode" | "locationId" | "locationName" | "countryIso2">,
  placeKeys?: string[],
) {
  const partnerId = await partnerIdForTour(tour);
  if (!partnerId) return 0;
  try {
    const { listDeliveryLocations } = await import("@/lib/server/delivery-locations");
    const { readPartnerDeliveryPrefs } = await import("@/lib/server/partner-delivery-prefs-store");
    const [locations, prefs] = await Promise.all([
      listDeliveryLocations({ activeOnly: false }),
      readPartnerDeliveryPrefs(partnerId),
    ]);
    return startPriceEurForPlace(prefs, locations, placeKeys?.length ? placeKeys : dedicatedTourPlaceKeys(tour));
  } catch (error) {
    console.warn("[tour-start-prices] price lookup failed", error);
    return 0;
  }
}

export async function startPricesByPartnerPlace(
  partnerIds: string[],
  locations: DeliveryLocationView[],
) {
  const { readPartnerDeliveryPrefsMap } = await import("@/lib/server/partner-delivery-prefs-store");
  const prefsByPartner = await readPartnerDeliveryPrefsMap(partnerIds);
  return { prefsByPartner, locations };
}
