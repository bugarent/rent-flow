import {
  AUTO_PICKUP_COMFORT_MS,
  MIN_BOOKING_LEAD_MS,
  clampPickupSelection,
  earliestPickupIsoDate,
  isPickupSlotAllowed,
  suggestPickupSelection,
} from "@/lib/bookings/lead-time";
import { CATALOG_AIRPORTS } from "@/lib/catalog/airports";
import { primaryTimezoneForCountry } from "@/lib/catalog/country-timezones";
import { isCityLocationCode, nearestAirportCode } from "@/lib/catalog/search-places";
import { getZonedParts, normalizeIanaTimeZone, parseClientBookingInstant } from "@/lib/datetime/airport-timezone";
import { locationCountryIso2 } from "@/lib/extras/country-scope";

export const SEARCH_TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hours = String(Math.floor(i / 2)).padStart(2, "0");
  return `${hours}:${i % 2 === 0 ? "00" : "30"}`;
});

/** Timezone of a search pickup place; "" while no place is chosen. */
export function searchPickupTimeZone(pickup: string | null | undefined, countryIso2?: string | null): string {
  const code = String(pickup || "").trim();
  if (code) {
    const iata = (isCityLocationCode(code) ? nearestAirportCode(code) : code).toUpperCase();
    const catalog = CATALOG_AIRPORTS.find((airport) => airport.iata === iata);
    if (catalog?.timezone) return normalizeIanaTimeZone(catalog.timezone);
  }
  const iso2 = String(countryIso2 || "").trim() || locationCountryIso2(code);
  return iso2 ? primaryTimezoneForCountry(iso2) : "";
}

/** Current wall-clock time at the pickup place, expressed as a local Date for the lead-time helpers. */
function wallClock(timeZone: string, now: Date): Date {
  if (!timeZone) return now;
  const p = getZonedParts(now, timeZone);
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, now.getMilliseconds());
}

export function searchEarliestPickupDate(timeZone: string, now = new Date()) {
  return earliestPickupIsoDate(wallClock(timeZone, now));
}

export function isSearchPickupAllowed(dateIso: string, time: string, timeZone: string, now = new Date()) {
  return isPickupSlotAllowed(dateIso, time, wallClock(timeZone, now));
}

/** Default pickup: the first slot at least three hours from now. */
export function defaultSearchPickup(timeZone: string, now = new Date()) {
  return suggestPickupSelection("", SEARCH_TIME_OPTIONS, wallClock(timeZone, now));
}

export function clampSearchPickup(dateIso: string, time: string, timeZone: string, now = new Date()) {
  if (!dateIso) return defaultSearchPickup(timeZone, now);
  return clampPickupSelection(dateIso, time, SEARCH_TIME_OPTIONS, wallClock(timeZone, now));
}

/** Real instant of a search datetime in the pickup timezone. */
export function searchPickupInstant(raw: string, timeZone: string): Date | null {
  try {
    return parseClientBookingInstant(raw, timeZone);
  } catch {
    return null;
  }
}

/**
 * Server-side guard for search links: a pickup sooner than two hours moves to the
 * default three-hour slot, keeping the rental length.
 */
export function normalizeSearchRange(
  startDate: string | undefined,
  endDate: string | undefined,
  timeZone: string,
  now = new Date(),
): { startDate: string | undefined; endDate: string | undefined } {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(startDate || "").trim());
  if (!match) return { startDate, endDate };
  const instant = searchPickupInstant(match[0], timeZone);
  if (!instant || instant.getTime() >= now.getTime() + MIN_BOOKING_LEAD_MS) return { startDate, endDate };

  const p = getZonedParts(new Date(now.getTime() + MIN_BOOKING_LEAD_MS + AUTO_PICKUP_COMFORT_MS), timeZone);
  const step = 30 * 60 * 1000;
  const target = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, now.getMilliseconds());
  const nextStart = new Date(Math.ceil(target / step) * step).toISOString().slice(0, 16);

  const end = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(String(endDate || "").trim());
  if (!end || end[0] > nextStart) return { startDate: nextStart, endDate };
  const wall = (value: string) => Date.parse(`${value}:00Z`);
  const length = Math.max(24 * 60 * 60 * 1000, wall(end[0]) - wall(match[0]));
  const nextEnd = new Date(wall(nextStart) + length).toISOString().slice(0, 16);
  return { startDate: nextStart, endDate: nextEnd };
}
