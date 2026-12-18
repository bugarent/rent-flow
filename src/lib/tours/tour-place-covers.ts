export type TourPlaceCoverMap = Record<string, string>;

export type TourCoverPlace = {
  id: string;
  city: string;
  country: string;
  coverUrl: string;
  fallbackUrl: string;
};

export function cleanTourCoverLocationId(raw: string): string {
  const id = raw.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 80) return "";
  return id;
}

export function cleanTourCoverUrl(raw: string): string {
  const url = raw.trim();
  if (url.startsWith("/") && !url.startsWith("//") && url.length <= 500) return url;
  if (url.startsWith("https://") && url.length <= 500) return url;
  return "";
}

/** Admin cover for a destination card, matched by place code or location id. */
export function tourPlaceCoverUrl(keys: string[], covers: TourPlaceCoverMap): string {
  for (const key of keys) {
    const hit = covers[key] || covers[key.toLowerCase()];
    if (hit) return hit;
  }
  return "";
}
