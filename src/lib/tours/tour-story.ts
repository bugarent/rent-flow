import { tourFill, tourPeopleNote, tourUi } from "@/lib/tours/tour-ui";

export const TOUR_TITLE_MAX = 40;
export const TOUR_DAY_MAX = 30;
export const TOUR_DAY_TEXT_MAX = 800;
export const TOUR_SUMMARY_MAX = 500;
export const TOUR_PEOPLE_MAX = 500;

export function clampTourText(value: string, max: number) {
  return Array.from(value).slice(0, max).join("");
}

export function tourScheduleDayLabel(locale: string, day: number) {
  if (locale === "ka") return `${day} დღე`;
  if (locale === "ru") {
    const n = day % 100;
    const n10 = n % 10;
    const word =
      n10 === 1 && n !== 11 ? "день" : n10 >= 2 && n10 <= 4 && (n < 12 || n > 14) ? "дня" : "дней";
    return `${day} ${word}`;
  }
  return tourFill(tourUi(locale, "Day {n}", "დღე {n}", "День {n}"), { n: day });
}

export type TourStory = {
  title: string;
  dayCount: number;
  days: string[];
  summary: string;
  /** How many people can join this tour. */
  groupSize: number | null;
  /** Fewest people required for the tour to run. */
  minPeople: number | null;
  /** Price for one person, stored in EUR for the public site. */
  pricePerPersonEur: number | null;
};

export function readTourCount(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isInteger(n) || n < 1 || n > TOUR_PEOPLE_MAX) return null;
  return n;
}

export function tourGroupSummary(
  locale: string,
  groupSize: number | null,
  minPeople: number | null,
): string {
  if (!groupSize && !minPeople) return "";
  if (locale === "ka") {
    if (minPeople && groupSize) return `მინ. ${minPeople} · ${groupSize} ადამიანი`;
    if (groupSize) return `${groupSize} ადამიანი`;
    return `მინ. ${minPeople} ადამიანი`;
  }
  if (locale === "ru") {
    const people = (n: number) => {
      const mod100 = n % 100;
      const mod10 = n % 10;
      if (mod10 === 1 && mod100 !== 11) return "человек";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "человека";
      return "человек";
    };
    if (minPeople && groupSize) return `мин. ${minPeople} · ${groupSize} ${people(groupSize)}`;
    if (groupSize) return `${groupSize} ${people(groupSize)}`;
    return `мин. ${minPeople} ${people(minPeople || 1)}`;
  }
  if (minPeople && groupSize) {
    return tourFill(tourUi(locale, "min. {min} · {n} people", "მინ. {min} · {n} ადამიანი", "мин. {min} · {n} человек"), {
      min: minPeople,
      n: groupSize,
    });
  }
  if (groupSize) return tourPeopleNote(locale, groupSize);
  return tourFill(tourUi(locale, "min. {n} people", "მინ. {n} ადამიანი", "мин. {n} человек"), { n: minPeople || 1 });
}

export function tourPerPersonPriceLabel(locale: string, price: string): string {
  if (locale === "ka") return `${price} ერთ ადამიანზე`;
  if (locale === "ru") return `${price} за человека`;
  return tourFill(tourUi(locale, "{price} per person", "{price} ერთ ადამიანზე", "{price} за человека"), { price });
}

function asRow(details: unknown): Record<string, unknown> | null {
  return details && typeof details === "object" ? (details as Record<string, unknown>) : null;
}

export function readTourStory(details: unknown, fallbackTitle = ""): TourStory | null {
  const row = asRow(details);
  if (!row) return null;
  // Require an explicit tour marker — do not treat empty tourItinerary/tourDays
  // leftovers as tours (that mislabeled car listings as "ტური" in moderation).
  const title = String(row.tourTitle ?? "").trim();
  const isTour = row.listingKind === "tour" || Boolean(title);
  if (!isTour) return null;
  const dayCountRaw = Number(row.tourDays);
  const dayCount =
    Number.isInteger(dayCountRaw) && dayCountRaw >= 1 && dayCountRaw <= TOUR_DAY_MAX ? dayCountRaw : 1;
  const rawDays = Array.isArray(row.tourItinerary) ? row.tourItinerary : [];
  const days = rawDays
    .slice(0, TOUR_DAY_MAX)
    .map((item) => clampTourText(String(item ?? ""), TOUR_DAY_TEXT_MAX));
  const priceEur = Number(row.tourPricePerPersonEur);
  return {
    title: clampTourText(String(row.tourTitle || fallbackTitle || ""), TOUR_TITLE_MAX),
    dayCount,
    days: days.length ? days : [""],
    summary: clampTourText(String(row.tourSummary || ""), TOUR_SUMMARY_MAX),
    groupSize: readTourCount(row.tourGroupSize),
    minPeople: readTourCount(row.tourMinPeople),
    pricePerPersonEur: Number.isFinite(priceEur) && priceEur > 0 ? priceEur : null,
  };
}
