import "server-only";

import { cachedPublicRead } from "@/lib/server/public-data-cache";
import { getSearchDeliveryAirports } from "@/lib/server/delivery-locations";
import {
  getPopularAirportsLayoutSetting,
  loadHomepageAirports,
  loadHomepageCategories,
} from "@/lib/server/homepage";
import { getHomepageInfoContent } from "@/lib/server/homepage-info-blocks-store";
import { getPublicHomepageGoogleReviews } from "@/lib/server/homepage-google-reviews-store";
import { getPublicCustomBookingChannels } from "@/lib/server/custom-booking-channels-store";
import { hasFooterContact } from "@/lib/catalog/footer-contact";
import { getPublicFooterContact } from "@/lib/server/footer-contact-store";
import { getPublicCountryCovers } from "@/lib/server/country-covers-store";
import { getFxRates } from "@/lib/server/preferences";

const nonEmpty = (rows: unknown[]) => rows.length > 0;

export const cachedSearchDeliveryAirports = cachedPublicRead(
  "search-delivery-airports:fleet-size",
  getSearchDeliveryAirports,
  { keep: nonEmpty },
);
// ":v2": earlier entries could hold the built-in cards cached as if they were saved data.
export const cachedHomepageAirports = cachedPublicRead("homepage-airports:v2", loadHomepageAirports, {
  keep: nonEmpty,
});
export const cachedHomepageCategories = cachedPublicRead(
  "homepage-categories:v2",
  loadHomepageCategories,
  { keep: nonEmpty },
);
export const cachedHomepageTours = cachedPublicRead(
  "homepage-tours:v1",
  async () => {
    const { loadHomepageTours } = await import("@/lib/server/homepage-tours");
    return loadHomepageTours();
  },
);
export const cachedPopularAirportsLayout = cachedPublicRead(
  "popular-airports-layout",
  getPopularAirportsLayoutSetting,
);
export const cachedHomepageInfoContent = cachedPublicRead("homepage-info", getHomepageInfoContent);
export const cachedHomepageGoogleReviews = cachedPublicRead(
  "homepage-google-reviews",
  getPublicHomepageGoogleReviews,
);
export const cachedCustomBookingChannels = cachedPublicRead(
  "custom-booking-channels",
  getPublicCustomBookingChannels,
);
export const cachedCountryCovers = cachedPublicRead("country-covers", getPublicCountryCovers);
export const cachedFooterContact = cachedPublicRead("footer-contact:v2", getPublicFooterContact, {
  // A timed-out or failed read is an empty contact. Caching that hides the
  // phone, email, and address until the cache expires.
  keep: hasFooterContact,
});
export const cachedFxRates = cachedPublicRead("fx-rates", getFxRates, { revalidate: 3600 });
