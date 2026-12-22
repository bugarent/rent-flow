import "server-only";

import { findSearchPlace, normalizeLocationCode } from "@/lib/catalog/search-places";
import type { DeliveryLocationView } from "@/lib/delivery/pricing";
import type { DeliveryPriceRowLike } from "@/lib/delivery/trip-fees";
import { listDeliveryLocations } from "@/lib/server/delivery-locations";
import { approvedPartnerPlaceGroups } from "@/lib/server/partner-search-coverage";
import type { PartnerDeliveryPref } from "@/lib/server/partner-delivery-prefs-store";

function partnerKey(raw: string | null | undefined) {
  return String(raw || "").trim().replace(/^file-partner-/, "");
}

export type SearchCabinet = {
  byPartner: Map<string, Set<string>>;
  byKey: Map<string, DeliveryLocationView>;
};

function indexLocations(locations: DeliveryLocationView[]) {
  const byKey = new Map<string, DeliveryLocationView>();
  for (const loc of locations) {
    for (const value of [loc.id, loc.iata, loc.airportId]) {
      const key = normalizeLocationCode(value || "").toUpperCase();
      if (key && !byKey.has(key)) byKey.set(key, loc);
    }
  }
  return byKey;
}

export function expandPlaceKeys(raw: string | null | undefined, byKey: Map<string, DeliveryLocationView>): string[] {
  const keys = new Set<string>();
  const norm = normalizeLocationCode(raw || "").toUpperCase();
  if (!norm) return [];
  keys.add(norm);
  const place = findSearchPlace(norm);
  if (place?.code) keys.add(normalizeLocationCode(place.code).toUpperCase());
  for (const key of [...keys]) {
    const loc = byKey.get(key);
    if (!loc) continue;
    for (const value of [loc.id, loc.iata, loc.airportId]) {
      const k = normalizeLocationCode(value || "").toUpperCase();
      if (k) keys.add(k);
    }
  }
  return [...keys];
}

/** Personal-info places for every approved partner, including people approved later. */
export async function loadSearchCabinet(): Promise<SearchCabinet> {
  const [allGroups, locations] = await Promise.all([
    approvedPartnerPlaceGroups(),
    listDeliveryLocations({ activeOnly: false }),
  ]);
  const byKey = indexLocations(locations);
  const { restrictGroupsToPrimaryCountry } = await import("@/lib/server/cross-border-coverage");
  const groups = await restrictGroupsToPrimaryCountry(allGroups, (code) => byKey.get(code)?.countryIso2 || undefined);
  const byPartner = new Map<string, Set<string>>();
  for (const group of groups) {
    const keys = new Set(group.codes.flatMap((code) => expandPlaceKeys(code, byKey)));
    if (!keys.size) continue;
    const bare = partnerKey(group.partnerId);
    for (const id of new Set([bare, group.partnerId.trim(), bare ? `file-partner-${bare}` : ""])) {
      if (!id) continue;
      const set = byPartner.get(id) ?? new Set<string>();
      for (const key of keys) set.add(key);
      byPartner.set(id, set);
    }
  }
  return { byPartner, byKey };
}

export function partnerIdsForPlace(cabinet: SearchCabinet, placeCode: string): string[] {
  const wanted = new Set(expandPlaceKeys(placeCode, cabinet.byKey));
  if (!wanted.size) return [];
  const ids = new Set<string>();
  for (const [partnerId, keys] of cabinet.byPartner) {
    if (![...wanted].some((key) => keys.has(key))) continue;
    const bare = partnerKey(partnerId);
    if (bare) ids.add(bare);
  }
  return [...ids];
}

function allowedFor(cabinet: SearchCabinet, partnerId: string): Set<string> {
  const bare = partnerKey(partnerId);
  return (
    cabinet.byPartner.get(partnerId) ||
    cabinet.byPartner.get(bare) ||
    cabinet.byPartner.get(`file-partner-${bare}`) ||
    new Set()
  );
}

function placeAllowed(cabinet: SearchCabinet, allowed: Set<string>, placeCode: string) {
  return expandPlaceKeys(placeCode, cabinet.byKey).some((key) => allowed.has(key));
}

function rowKeys(row: DeliveryPriceRowLike, cabinet: SearchCabinet) {
  return [row.deliveryLocationId, row.deliveryLocation?.id, row.deliveryLocation?.airport?.iata].flatMap((value) =>
    expandPlaceKeys(String(value || ""), cabinet.byKey),
  );
}

function locationFor(cabinet: SearchCabinet, raw: string) {
  for (const key of expandPlaceKeys(raw, cabinet.byKey)) {
    const loc = cabinet.byKey.get(key);
    if (loc) return loc;
  }
  return undefined;
}

function prefsFor(map: Map<string, PartnerDeliveryPref[]> | undefined, partnerId: string) {
  if (!map) return [];
  const bare = partnerKey(partnerId);
  for (const id of [partnerId, bare, `file-partner-${bare}`]) {
    const prefs = map.get(id);
    if (prefs?.length) return prefs;
  }
  return [];
}

function servesCountry(cabinet: SearchCabinet, allowed: Set<string>, iso2: string) {
  for (const key of allowed) {
    const loc = cabinet.byKey.get(key);
    if (loc?.countryIso2?.toUpperCase() === iso2) return true;
    if (findSearchPlace(key)?.countryIso2 === iso2) return true;
  }
  return false;
}

type ScopedCar = {
  id?: string;
  partnerId?: string;
  partner?: { id?: string };
  description?: string | null;
  deliveryPrices?: DeliveryPriceRowLike[];
};

/** Place ids from the listing's delivery rows (already merged with the partner's Delivery page). */
export function listingOfferedPlaceIds(car: {
  description?: string | null;
  deliveryPrices?: DeliveryPriceRowLike[];
}): string[] {
  return (car.deliveryPrices || [])
    .flatMap((row) => [
      String(row.deliveryLocationId || row.deliveryLocation?.id || ""),
      String(row.deliveryLocation?.airport?.iata || ""),
    ])
    .filter(Boolean);
}

function offeredPlaces(cabinet: SearchCabinet, personal: Set<string>, rawIds: string[]) {
  const out = new Set<string>();
  for (const raw of rawIds) {
    const keys = expandPlaceKeys(raw, cabinet.byKey);
    if (!keys.some((key) => personal.has(key))) continue;
    for (const key of keys) out.add(key);
  }
  return out;
}

/** Offered places that also have an enabled price saved on the partner's Delivery page (0 = free). */
function pricedPlaces(cabinet: SearchCabinet, offered: Set<string>, prefs: PartnerDeliveryPref[]) {
  const out = new Set<string>();
  for (const pref of prefs) {
    if (pref.enabled === false) continue;
    const loc = locationFor(cabinet, pref.deliveryLocationId);
    if (!loc || loc.isActive === false) continue;
    const keys = expandPlaceKeys(pref.deliveryLocationId, cabinet.byKey);
    if (!keys.some((key) => offered.has(key))) continue;
    for (const key of keys) out.add(key);
  }
  return out;
}

/**
 * A listing is shown at a place only when the place is in the partner's personal
 * info and the partner switched it ON with a price on the Delivery page.
 */
export function scopeCarsToPersonalPlaces<T extends ScopedCar>(
  cars: T[],
  cabinet: SearchCabinet,
  opts: {
    pickup?: string;
    dropoff?: string;
    countryIso2?: string;
    prefsByPartner?: Map<string, PartnerDeliveryPref[]>;
    /** Listing's own assigned place ids (from deliveryPrices only). */
    listingPlacesByCar: Map<string, string[]>;
    /** Pickup → other-country return the partner priced on the Delivery page. */
    crossBorderReturn?: (partnerId: string, pickup: string, dropoff: string) => boolean;
  },
): { cars: T[]; rejected: Array<{ id: string; reason: string }> } {
  const pickup = opts.pickup?.trim() || "";
  const dropoff = opts.dropoff?.trim() || "";
  const country = (opts.countryIso2 || "").trim().toUpperCase();
  const dropoffDiffers = Boolean(dropoff && normalizeLocationCode(dropoff) !== normalizeLocationCode(pickup || dropoff));
  const kept: T[] = [];
  const rejected: Array<{ id: string; reason: string }> = [];

  for (const car of cars) {
    const id = String(car.id || "");
    const pid = String(car.partnerId || car.partner?.id || "");
    const personal = allowedFor(cabinet, pid);
    if (!personal.size) {
      rejected.push({ id, reason: "partner has no places in personal info" });
      continue;
    }
    const offered = offeredPlaces(cabinet, personal, opts.listingPlacesByCar.get(id) || []);
    if (!offered.size) {
      rejected.push({ id, reason: "no Delivery-page place inside personal info" });
      continue;
    }
    const prefs = prefsFor(opts.prefsByPartner, pid);
    const allowed = pricedPlaces(cabinet, offered, prefs);
    const legs = [
      ...(pickup ? [{ code: pickup, label: "" }] : []),
      ...(dropoffDiffers ? [{ code: dropoff, label: "return " }] : []),
    ];
    const failure = legs
      .map(({ code, label }) => {
        if (label.startsWith("return") && opts.crossBorderReturn?.(pid, pickup, code)) return "";
        if (!placeAllowed(cabinet, personal, code)) return `personal info does not include ${label}${code}`;
        if (!placeAllowed(cabinet, offered, code)) return `Delivery page has ${label}${code} OFF`;
        if (!placeAllowed(cabinet, allowed, code)) return `no delivery price saved for ${label}${code}`;
        return "";
      })
      .find(Boolean);
    if (failure) {
      rejected.push({ id, reason: failure });
      continue;
    }
    if (!allowed.size) {
      rejected.push({ id, reason: "no delivery price saved for any of the listing's places" });
      continue;
    }
    if (country && !servesCountry(cabinet, allowed, country)) {
      rejected.push({ id, reason: `no priced place in ${country}` });
      continue;
    }
    const rows = (car.deliveryPrices || []).filter(
      (row) => row.deliveryLocation?.isActive !== false && rowKeys(row, cabinet).some((key) => allowed.has(key)),
    );
    if (!rows.length) {
      rejected.push({ id, reason: "no car-location rows for allowed places" });
      continue;
    }
    kept.push({ ...car, deliveryPrices: rows as T["deliveryPrices"] });
  }
  return { cars: kept, rejected };
}
