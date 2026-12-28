/** Sectors a partner can register for on “Become a Partner”. At least one required. */
export const PARTNER_BUSINESS_SECTORS = ["fleet", "tour"] as const;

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
 * Effective sectors for admin filters. Legacy partners with an empty list
 * are treated as car/fleet partners.
 */
export function effectiveBusinessSectors(raw: unknown): PartnerBusinessSector[] {
  const sectors = parseBusinessSectors(raw);
  return sectors.length ? sectors : ["fleet"];
}

export function partnerHasSector(raw: unknown, sector: PartnerBusinessSector): boolean {
  return effectiveBusinessSectors(raw).includes(sector);
}

/** A tour-only partner row: it carries a TOUR number and never a car PRT number. */
export function isTourOnlySector(raw: unknown): boolean {
  const sectors = parseBusinessSectors(raw);
  return sectors.includes("tour") && !sectors.includes("fleet");
}

/** First (primary) sector on a partner row — each application row should store exactly one. */
export function primaryBusinessSector(raw: unknown): PartnerBusinessSector {
  return effectiveBusinessSectors(raw)[0] || "fleet";
}

export function businessSectorLabels(
  locale: string,
): Record<PartnerBusinessSector, string> {
  if (locale === "ka") {
    return {
      fleet: "ავტოპარკის რეგისტრაცია",
      tour: "ტურის რეგისტრაცია",
    };
  }
  if (locale === "ru") {
    return {
      fleet: "Регистрация автопарка",
      tour: "Регистрация туров",
    };
  }
  return {
    fleet: "Fleet registration",
    tour: locale === "en" || !locale ? "Tour registration" : tourRegistrationLabel(locale),
  };
}

function tourRegistrationLabel(locale: string) {
  const labels: Record<string, string> = {
    de: "Tour-Registrierung",
    es: "Registro de tours",
    fr: "Inscription circuit",
    it: "Registrazione tour",
    nl: "Tourregistratie",
    pl: "Rejestracja wycieczek",
    tr: "Tur kaydı",
    ar: "تسجيل الجولات",
    zh: "行程注册",
    ko: "투어 등록",
    th: "ลงทะเบียนทัวร์",
  };
  return labels[locale] || "Tour registration";
}

export function formatBusinessSectors(
  sectors: PartnerBusinessSector[],
  locale = "en",
): string {
  if (!sectors.length) return "—";
  const labels = businessSectorLabels(locale);
  return sectors.map((s) => labels[s]).join(", ");
}
