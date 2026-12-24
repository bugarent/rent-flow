import "server-only";

import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_CONTENT_TAG } from "@/lib/server/public-data-cache";
import { clearSearchCatalog } from "@/lib/server/search-catalog";
import { purgePublicEdgeCache } from "@/lib/server/edge-cache";

/** Drop cached public data so the next request reads fresh content. */
export function revalidatePublicData() {
  clearSearchCatalog();
  try {
    void import("@/lib/server/homepage-tours")
      .then((m) => m.clearHomepageToursCache())
      .catch(() => undefined);
    void import("@/lib/server/tours-page")
      .then((m) => m.clearToursPageCache())
      .catch(() => undefined);
  } catch {
    /* optional */
  }
  try {
    revalidateTag(PUBLIC_CONTENT_TAG, { expire: 0 });
  } catch (error) {
    console.warn("[revalidate] public data", error);
  }
}

/** Drop cached public pages after an admin content save. */
export function revalidatePublishedContent() {
  revalidatePublicData();
  purgePublicEdgeCache();
  try {
    // SEO coverage / landing lists live in TTL memory — clear on every public publish.
    void import("@/lib/server/seo-coverage")
      .then((m) => m.clearSeoCoverageCache())
      .catch(() => undefined);
    void import("@/lib/seo/location-landings")
      .then((m) => m.clearSeoLocationCache())
      .catch(() => undefined);
  } catch {
    /* optional */
  }
  try {
    revalidatePath("/", "layout");
    revalidatePath("/cars");
    revalidatePath("/locations");
    revalidatePath("/sitemap-html");
    revalidatePath("/tours");
    revalidatePath("/sitemap.xml");
    revalidatePath("/robots.txt");
    revalidatePath("/terms");
    revalidatePath("/privacy");
    revalidatePath("/contact");
    revalidatePath("/about");
    revalidatePath("/help");
  } catch (error) {
    console.warn("[revalidate] public content", error);
  }
}

/** Search and the listing page must show an admin correction on the next request. */
export function revalidatePublishedListing(carId?: string) {
  revalidatePublishedContent();
  if (!carId) return;
  try {
    revalidatePath(`/cars/${carId}`);
  } catch (error) {
    console.warn("[revalidate] listing", carId, error);
  }
}
