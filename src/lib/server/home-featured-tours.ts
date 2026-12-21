import "server-only";

import { loadToursCatalog } from "@/lib/server/tours-page";
import { softTimeout } from "@/lib/server/soft-timeout";

/** The few fields a homepage tour card needs, so the client never receives the whole catalog. */
export type HomeFeaturedTour = {
  id: string;
  href: string;
  title: string;
  summary: string;
  imageUrl: string;
  dayCount: number;
  durationLabel: string;
  priceEur: number | null;
  ratingCount: number;
};

/** Below-fold sections stream after the hero, so waiting longer than the hero data does delays nothing visible. */
const WAIT_MS = 3500;

/** Up to `limit` published tours (best reviewed first); empty when the catalog is not ready in time. */
export async function loadHomeFeaturedTours(limit = 3): Promise<HomeFeaturedTour[]> {
  const catalog = await softTimeout(loadToursCatalog(), { places: [], tours: [] }, WAIT_MS);
  return catalog.tours
    .filter((tour) => Boolean(tour.slug) && Boolean(tour.imageUrl) && Boolean(tour.title))
    .map((tour) => {
      const price = tour.priceEur ?? tour.priceFromEur;
      return {
        id: tour.id,
        href: `/tours/${tour.slug}`,
        title: tour.title,
        summary: tour.summary || "",
        imageUrl: tour.imageUrl,
        dayCount: tour.dayCount,
        durationLabel: tour.durationLabel || "",
        priceEur: typeof price === "number" && price > 0 ? price : null,
        ratingCount: tour.reviews?.ratingCount ?? 0,
      };
    })
    .sort((a, b) => b.ratingCount - a.ratingCount || Number(b.priceEur !== null) - Number(a.priceEur !== null))
    .slice(0, limit);
}
