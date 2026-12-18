export const TOUR_TITLE_MAX = 40;
export const TOUR_DAY_MAX = 30;
export const TOUR_DAY_TEXT_MAX = 800;
export const TOUR_SUMMARY_MAX = 500;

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
  return day === 1 ? "Day 1" : `Day ${day}`;
}

export type TourStory = {
  title: string;
  dayCount: number;
  days: string[];
  summary: string;
};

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
  return {
    title: clampTourText(String(row.tourTitle || fallbackTitle || ""), TOUR_TITLE_MAX),
    dayCount,
    days: days.length ? days : [""],
    summary: clampTourText(String(row.tourSummary || ""), TOUR_SUMMARY_MAX),
  };
}
