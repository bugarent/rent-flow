/** Sectors a partner can register for on “Become a Partner”. At least one required. */
export const PARTNER_BUSINESS_SECTORS = ["fleet", "tour", "hotel"] as const;

export type PartnerBusinessSector = (typeof PARTNER_BUSINESS_SECTORS)[number];

const SECTOR_SET = new Set<string>(PARTNER_BUSINESS_SECTORS);

export function isPartnerBusinessSector(value: unknown): value is PartnerBusinessSector {
  return typeof value === "string" && SECTOR_SET.has(value);
}

/** Unique valid sectors; empty when none selected. */
export function parseBusinessSectors(raw: unknown): PartnerBusinessSector[] {
  if (!Array.isArray(raw)) return [];
  const out: PartnerBusinessSector[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const key = String(item || "")
      .trim()
      .toLowerCase();
    if (!isPartnerBusinessSector(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/**
 * Effective sectors for admin filters. Legacy partners with an empty list are
 * treated as car/fleet partners so existing PRT rows stay on the Cars tab.
 */
export function effectiveBusinessSectors(raw: unknown): PartnerBusinessSector[] {
  const sectors = parseBusinessSectors(raw);
  return sectors.length ? sectors : ["fleet"];
}

export function partnerHasSector(raw: unknown, sector: PartnerBusinessSector): boolean {
  return effectiveBusinessSectors(raw).includes(sector);
}

/** First (primary) sector on a partner row — each application row should store exactly one. */
export function primaryBusinessSector(raw: unknown): PartnerBusinessSector {
  return effectiveBusinessSectors(raw)[0] || "fleet";
}

/** True when hotel is selected and fleet is not — hotel-only field labels apply. */
export function isHotelOnlyPartner(raw: unknown): boolean {
  const sectors = parseBusinessSectors(raw);
  return sectors.includes("hotel") && !sectors.includes("fleet") && !sectors.includes("tour");
}

/**
 * Hotel-oriented labels (no brand name, hotel photo/address) when hotel is selected
 * and fleet is not — tour+hotel still uses hotel address labels without car branding.
 */
export function partnerUsesHotelLabels(raw: unknown): boolean {
  const sectors = parseBusinessSectors(raw);
  return sectors.includes("hotel") && !sectors.includes("fleet");
}

export function businessSectorLabels(
  locale: string,
): Record<PartnerBusinessSector, string> {
  if (locale === "ka") {
    return {
      fleet: "ავტოპარკის რეგისტრაცია",
      tour: "ტურის რეგისტრაცია",
      hotel: "სასტუმროს რეგისტრაცია",
    };
  }
  if (locale === "ru") {
    return {
      fleet: "Регистрация автопарка",
      tour: "Регистрация туров",
      hotel: "Регистрация гостиницы",
    };
  }
  return {
    fleet: "Fleet registration",
    tour: "Tour registration",
    hotel: "Hotel registration",
  };
}

export function formatBusinessSectors(
  sectors: PartnerBusinessSector[],
  locale = "en",
): string {
  if (!sectors.length) return "—";
  const labels = businessSectorLabels(locale);
  return sectors.map((s) => labels[s]).join(", ");
}
