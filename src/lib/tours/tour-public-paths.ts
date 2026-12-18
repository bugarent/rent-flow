import type { TourPlaceCard } from "@/lib/tours/tours-catalog";

/** Clean, indexable URL for one tour destination. No query string. */
export function tourPlacePath(code: string) {
  return `/tours/place/${encodeURIComponent(code)}`;
}

export function findTourPlace(places: TourPlaceCard[], raw: string): TourPlaceCard | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return (
    places.find(
      (card) => card.code.toLowerCase() === key || card.keys.some((item) => item.toLowerCase() === key),
    ) ?? null
  );
}
