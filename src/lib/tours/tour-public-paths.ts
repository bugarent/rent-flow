import type { TourPlaceCard } from "@/lib/tours/tours-catalog";
import { canonicalTourPlaceCode } from "@/lib/tours/tour-place-aliases";

/** Clean, indexable URL for one tour destination. No query string. */
export function tourPlacePath(code: string) {
  return `/tours/place/${encodeURIComponent(code)}`;
}

export function findTourPlace(places: TourPlaceCard[], raw: string): TourPlaceCard | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  const canonical = canonicalTourPlaceCode(raw)?.toLowerCase() || "";
  return (
    places.find((card) => {
      const code = card.code.toLowerCase();
      if (code === key || code === canonical) return true;
      return card.keys.some((item) => {
        const value = item.toLowerCase();
        return value === key || value === canonical;
      });
    }) ?? null
  );
}
