import { primaryTimezoneForCountry } from "@/lib/catalog/country-timezones";
import { airportLocalToUtc, getZonedParts } from "@/lib/datetime/airport-timezone";

export const TOUR_BOOKING_LEAD_MS = 24 * 60 * 60 * 1000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

export function normalizeTourTimeslot(value: string) {
  const match = TIME_RE.exec(String(value || "").trim());
  if (!match) return "";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return "";
  return `${pad2(hour)}:${pad2(minute)}`;
}

/** Guest-chosen time; also reads legacy hour-only slots such as "15". */
export function guestTourTimeslot(value: string) {
  const raw = String(value || "").trim();
  return normalizeTourTimeslot(/^\d{1,2}$/.test(raw) ? `${raw}:00` : raw);
}

export function tourBookingTimeZone(countryIso2: string) {
  return primaryTimezoneForCountry(countryIso2);
}

export function tourCalendarDateInZone(now: Date, timeZone: string) {
  const parts = getZonedParts(now, timeZone);
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

export function addTourCalendarDays(ymd: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const next = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  return next.toISOString().slice(0, 10);
}

export function tourBookingCutoff(now = new Date()) {
  return new Date(now.getTime() + TOUR_BOOKING_LEAD_MS);
}

/** First calendar day a guest may search, 24 hours after the current local time. */
export function earliestTourSearchDate(now = new Date()) {
  const cutoff = tourBookingCutoff(now);
  return `${cutoff.getFullYear()}-${pad2(cutoff.getMonth() + 1)}-${pad2(cutoff.getDate())}`;
}

export function tourSlotStartsAt(tourDate: string, timeslot: string, countryIso2: string) {
  const time = normalizeTourTimeslot(timeslot) || "09:00";
  if (!DATE_RE.test(tourDate)) return null;
  try {
    return airportLocalToUtc(tourDate, time, tourBookingTimeZone(countryIso2));
  } catch {
    return null;
  }
}

export function isTourSlotBookable(
  tourDate: string,
  timeslot: string,
  countryIso2: string,
  now = new Date(),
) {
  const time = normalizeTourTimeslot(timeslot);
  const start = tourSlotStartsAt(tourDate, time || "23:59", countryIso2);
  if (!start) return false;
  return start.getTime() >= tourBookingCutoff(now).getTime();
}

export function bookableTourTimeslots(
  tourDate: string,
  timeslots: string[],
  countryIso2: string,
  now = new Date(),
) {
  const slots = timeslots.map((slot) => String(slot || "").trim()).filter(Boolean);
  const list = slots.length ? slots : ["09:00"];
  return list.filter((slot) => isTourSlotBookable(tourDate, slot, countryIso2, now));
}

export function tourDateHasBookableStart(
  tourDate: string,
  timeslots: string[],
  countryIso2: string,
  guestChoosesTime = false,
  now = new Date(),
) {
  if (guestChoosesTime) return isTourSlotBookable(tourDate, "23:59", countryIso2, now);
  return bookableTourTimeslots(tourDate, timeslots, countryIso2, now).length > 0;
}

export function defaultGuestTourTimeslot(
  tourDate: string,
  timeslots: string[],
  countryIso2: string,
  now = new Date(),
) {
  const open = bookableTourTimeslots(tourDate, timeslots.map(guestTourTimeslot).filter(Boolean), countryIso2, now);
  if (open[0]) return open[0];
  if (!tourDateHasBookableStart(tourDate, timeslots, countryIso2, true, now)) return "";
  const cutoff = tourBookingCutoff(now);
  const parts = getZonedParts(cutoff, tourBookingTimeZone(countryIso2));
  const cutoffDate = `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  if (tourDate > cutoffDate) return "00:00";
  const candidate = `${pad2(parts.hour)}:${pad2(parts.minute)}`;
  if (isTourSlotBookable(tourDate, candidate, countryIso2, now)) return candidate;
  if (parts.minute < 59) {
    const bumped = `${pad2(parts.hour)}:${pad2(parts.minute + 1)}`;
    if (isTourSlotBookable(tourDate, bumped, countryIso2, now)) return bumped;
  }
  return isTourSlotBookable(tourDate, "23:59", countryIso2, now) ? "23:59" : "";
}

export function earliestTourBookingDate(
  timeslots: string[],
  countryIso2: string,
  now = new Date(),
  guestChoosesTime = false,
) {
  const timeZone = tourBookingTimeZone(countryIso2);
  const today = tourCalendarDateInZone(now, timeZone);
  for (let offset = 0; offset < 90; offset += 1) {
    const date = addTourCalendarDays(today, offset);
    if (tourDateHasBookableStart(date, timeslots, countryIso2, guestChoosesTime, now)) return date;
  }
  return addTourCalendarDays(today, 1);
}

export function isTourSearchDateOpen(tourDate: string, now = new Date()) {
  return DATE_RE.test(tourDate) && tourDate >= earliestTourSearchDate(now);
}
