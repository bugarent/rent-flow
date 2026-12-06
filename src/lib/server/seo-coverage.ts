import "server-only";

import { CURRENCIES } from "@/lib/i18n/config";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { cachedPublicRead } from "@/lib/server/public-data-cache";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { isDbOfflineError } from "@/lib/server/db-errors";

export type SeoAreaServedPlace =
  | { "@type": "Country"; name: string }
  | { "@type": "Airport"; name: string; iataCode?: string }
  | { "@type": "City"; name: string; containedInPlace?: { "@type": "Country"; name: string } };

export type SeoCoverage = {
  areaServed: SeoAreaServedPlace[];
  currenciesAccepted: string;
  countries: Array<{ iso2: string; name: string }>;
  airports: Array<{ iata: string; name: string; cityName: string; countryIso2: string; updatedAt: string | null }>;
  cities: Array<{ name: string; countryIso2: string; countryName: string }>;
  fetchedAt: string;
};

/** Local display currency hint for schema.org currenciesAccepted / AggregateOffer. */
const COUNTRY_CURRENCY: Record<string, string> = {
  GE: "GEL",
  AM: "AMD",
  AZ: "AZN",
  TR: "TRY",
  PL: "PLN",
  DE: "EUR",
  FR: "EUR",
  ES: "EUR",
  IT: "EUR",
  NL: "EUR",
  AT: "EUR",
  BE: "EUR",
  GR: "EUR",
  CY: "EUR",
  HR: "EUR",
  ME: "EUR",
  RS: "RSD",
  AL: "ALL",
  MK: "MKD",
  XK: "EUR",
  UA: "UAH",
  GB: "GBP",
  US: "USD",
  AE: "AED",
  SA: "SAR",
  EG: "EGP",
  TH: "THB",
  KR: "KRW",
  CN: "CNY",
  RU: "RUB",
};

function localizedJsonName(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object" && value !== null) {
    const row = value as Record<string, unknown>;
    for (const key of ["en", "ka", "ru", "de", "fr", "pl", "es", "it", "nl", "tr", "ar", "zh", "ko", "th"]) {
      const hit = row[key];
      if (typeof hit === "string" && hit.trim()) return hit.trim();
    }
  }
  return "";
}

export function currenciesForCountry(iso2?: string | null): string {
  const local = iso2 ? COUNTRY_CURRENCY[iso2.trim().toUpperCase()] : undefined;
  const set = new Set<string>([...CURRENCIES, ...(local ? [local] : [])]);
  return [...set].join(", ");
}

export function offerCurrencyForCountry(iso2?: string | null): string {
  return "EUR";
}

const memory = createTtlCache<SeoCoverage>(60_000);

async function loadSeoCoverageFromDb(): Promise<SeoCoverage | null> {
  try {
    const { prisma } = await import("@/lib/prisma");
    const [countries, airports] = await Promise.all([
      prisma.country.findMany({
        where: { isActive: true },
        select: { iso2: true, name: true },
        orderBy: [{ sortOrder: "asc" }, { iso2: "asc" }],
      }),
      prisma.airport.findMany({
        where: { isActive: true },
        select: {
          iata: true,
          name: true,
          createdAt: true,
          city: {
            select: {
              name: true,
              isActive: true,
              country: { select: { iso2: true, name: true, isActive: true } },
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { iata: "asc" }],
        take: 2000,
      }),
    ]);

    const countryRows = countries
      .map((c) => ({
        iso2: c.iso2.toUpperCase(),
        name: localizedJsonName(c.name) || worldCountryName(c.iso2) || c.iso2.toUpperCase(),
      }))
      .filter((c) => c.iso2.length === 2);

    const airportRows: SeoCoverage["airports"] = [];
    const cityMap = new Map<string, SeoCoverage["cities"][number]>();

    for (const airport of airports) {
      const countryIso2 = airport.city.country.iso2.toUpperCase();
      if (!airport.city.isActive || !airport.city.country.isActive) continue;
      const countryName =
        localizedJsonName(airport.city.country.name) ||
        worldCountryName(countryIso2) ||
        countryIso2;
      const cityName = localizedJsonName(airport.city.name) || airport.iata;
      const airportName = localizedJsonName(airport.name) || `${cityName} Airport`;
      airportRows.push({
        iata: airport.iata.toUpperCase(),
        name: airportName,
        cityName,
        countryIso2,
        updatedAt: airport.createdAt?.toISOString?.() || null,
      });
      const cityKey = `${countryIso2}:${cityName.toLowerCase()}`;
      if (!cityMap.has(cityKey)) {
        cityMap.set(cityKey, { name: cityName, countryIso2, countryName });
      }
      if (!countryRows.some((c) => c.iso2 === countryIso2)) {
        countryRows.push({ iso2: countryIso2, name: countryName });
      }
    }

    const cities = [...cityMap.values()].sort((a, b) => a.name.localeCompare(b.name));
    const areaServed: SeoAreaServedPlace[] = [
      ...countryRows
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ "@type": "Country" as const, name: c.name })),
      ...airportRows.map((a) => ({
        "@type": "Airport" as const,
        name: a.name,
        iataCode: a.iata,
      })),
      ...cities.map((c) => ({
        "@type": "City" as const,
        name: c.name,
        containedInPlace: { "@type": "Country" as const, name: c.countryName },
      })),
    ];

    const currencySet = new Set<string>(CURRENCIES);
    for (const c of countryRows) {
      const cur = COUNTRY_CURRENCY[c.iso2];
      if (cur) currencySet.add(cur);
    }

    return {
      areaServed,
      currenciesAccepted: [...currencySet].join(", "),
      countries: countryRows.sort((a, b) => a.name.localeCompare(b.name)),
      airports: airportRows,
      cities,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[seo-coverage] load failed", error);
    }
    return null;
  }
}

/** Fallback when Neon is offline — keep Georgia hubs so schema stays valid. */
function fallbackCoverage(): SeoCoverage {
  return {
    areaServed: [
      { "@type": "Country", name: "Georgia" },
      { "@type": "Airport", name: "Kutaisi International Airport", iataCode: "KUT" },
      { "@type": "Airport", name: "Tbilisi International Airport", iataCode: "TBS" },
      { "@type": "Airport", name: "Batumi International Airport", iataCode: "BUS" },
      {
        "@type": "City",
        name: "Kutaisi",
        containedInPlace: { "@type": "Country", name: "Georgia" },
      },
    ],
    currenciesAccepted: [...CURRENCIES].join(", "),
    countries: [{ iso2: "GE", name: "Georgia" }],
    airports: [
      { iata: "KUT", name: "Kutaisi International Airport", cityName: "Kutaisi", countryIso2: "GE", updatedAt: null },
      { iata: "TBS", name: "Tbilisi International Airport", cityName: "Tbilisi", countryIso2: "GE", updatedAt: null },
      { iata: "BUS", name: "Batumi International Airport", cityName: "Batumi", countryIso2: "GE", updatedAt: null },
    ],
    cities: [{ name: "Kutaisi", countryIso2: "GE", countryName: "Georgia" }],
    fetchedAt: new Date().toISOString(),
  };
}

const cachedCoverage = cachedPublicRead(
  "seo-coverage-v1",
  async () => (await loadSeoCoverageFromDb()) ?? fallbackCoverage(),
  {
    revalidate: 300,
    keep: (value) => Boolean(value?.areaServed?.length),
  },
);

export async function getSeoCoverage(): Promise<SeoCoverage> {
  const hit = memory.get();
  if (hit) return hit;
  const value = await cachedCoverage();
  const next = value?.areaServed?.length ? value : fallbackCoverage();
  memory.set(next);
  return next;
}

export function clearSeoCoverageCache() {
  memory.clear();
}
