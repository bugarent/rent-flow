import { findSearchPlace, normalizeLocationCode, placeSlug } from "@/lib/catalog/search-places";
import {
  isSeoLandingLocale,
  seoLandingPath,
} from "@/lib/seo/location-landing-path";

/** Client-safe slug mirror of `locationSeoSlug` (avoids importing the server location catalog). */
function airportSeoSlug(iata: string): string | null {
  const place = findSearchPlace(iata);
  if (!place) return null;
  const city = placeSlug(place.cityName || place.code);
  if (place.kind === "city") return city || placeSlug(place.code) || null;
  const code = (place.iata || place.code).toLowerCase();
  return city ? `${city}-airport` : `${code}-airport`;
}

/** Prefer the localized SEO landing over `/airport/[iata]` for crawl equity. */
export function airportLandingHref(iata: string, locale: string): string {
  const code = normalizeLocationCode(iata);
  if (!code) return "/locations";
  const slug = airportSeoSlug(code);
  if (!slug) return `/airport/${encodeURIComponent(code)}`;
  const seoLocale = isSeoLandingLocale(locale) ? locale : "en";
  return seoLandingPath(seoLocale, slug);
}
