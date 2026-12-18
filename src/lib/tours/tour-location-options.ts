import { COUNTRY_PLACES, FALLBACK_PLACES } from "@/lib/catalog/country-places-data";
import { cityLocationCode, placeSlug } from "@/lib/catalog/search-places";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { dedicatedLocationOptions } from "@/lib/tours/dedicated-catalog";

export type TourLocationChoice = {
  id: string;
  code: string;
  city: string;
  country: string;
  countryIso2: string;
};

const seeds = { ...FALLBACK_PLACES, ...COUNTRY_PLACES };

function cleanIsoList(iso2s: string[]): string[] {
  return [...new Set(iso2s.map((iso) => iso.trim().toUpperCase()).filter((iso) => /^[A-Z]{2}$/.test(iso)))];
}

/** Cities and regions for the partner's operating countries. The 22 tour places stay selectable for those countries. */
export function tourLocationsForCountries(iso2s: string[]): TourLocationChoice[] {
  const wanted = cleanIsoList(iso2s);
  const dedicated = dedicatedLocationOptions();
  if (wanted.length === 0) return dedicated;

  const out: TourLocationChoice[] = [];
  const seen = new Set<string>();
  const add = (item: TourLocationChoice) => {
    if (seen.has(item.id)) return;
    seen.add(item.id);
    out.push(item);
  };

  for (const iso of wanted) {
    const country = worldCountryName(iso) || iso;
    const seed = seeds[iso];
    const names = new Map<string, string>();
    if (seed) {
      for (const [slug, name] of seed.cities) {
        if (slug && name) names.set(slug, name);
      }
      for (const [, city] of seed.airports ?? []) {
        const slug = placeSlug(city);
        if (slug && !names.has(slug)) names.set(slug, city);
      }
    }
    for (const [slug, name] of names) {
      const match = dedicated.find(
        (item) => item.countryIso2.toUpperCase() === iso && (item.id === slug || placeSlug(item.city) === slug),
      );
      if (match) {
        add(match);
        continue;
      }
      add({
        id: `${iso.toLowerCase()}-${slug}`,
        code: cityLocationCode(iso, slug),
        city: name,
        country,
        countryIso2: iso,
      });
    }
    for (const item of dedicated) {
      if (item.countryIso2.toUpperCase() === iso) add(item);
    }
  }

  out.sort((a, b) => a.country.localeCompare(b.country) || a.city.localeCompare(b.city));
  return out;
}

/** Keep a saved city visible when it is outside the current operating countries. */
export function withCurrentTourLocation(
  choices: TourLocationChoice[],
  current: { locationId: string; locationName: string; countryName: string; countryIso2: string },
): TourLocationChoice[] {
  const id = current.locationId.trim();
  if (!id || choices.some((item) => item.id === id)) return choices;
  return [
    {
      id,
      code: id.toUpperCase(),
      city: current.locationName || id,
      country: current.countryName || current.countryIso2,
      countryIso2: current.countryIso2,
    },
    ...choices,
  ];
}
