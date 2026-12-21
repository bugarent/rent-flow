import { Suspense } from "react";
import { HomeHeroWithIndividualBooking } from "@/components/landing/home-hero-with-individual-booking";
import { CategorySlider } from "@/components/landing/category-slider";
import { PopularAirports } from "@/components/landing/popular-airports";
import { GoogleReviewsCarousel } from "@/components/landing/google-reviews-carousel";
import { HowItWorksPanel, WhyChooseUsPanel } from "@/components/landing/why-and-how";
import { HomeActionCards } from "@/components/landing/home-action-cards";
import { HomeFeaturedTours } from "@/components/landing/home-featured-tours";
import { HomePartnerCta } from "@/components/landing/home-partner-cta";
import { HomeValueStrip } from "@/components/landing/home-value-strip";
import { loadHomeFeaturedTours } from "@/lib/server/home-featured-tours";
import { JsonLd } from "@/components/seo/json-ld";
import { airportLandingHref } from "@/lib/seo/airport-landing-href";
import {
  cachedCountryCovers,
  cachedCustomBookingChannels,
  cachedHomepageAirports,
  cachedHomepageCategories,
  cachedHomepageGoogleReviews,
  cachedHomepageInfoContent,
  cachedPopularAirportsLayout,
  cachedSearchDeliveryAirports,
} from "@/lib/server/public-page-data";
import { defaultHomepageInfoContent } from "@/lib/server/homepage-info-blocks-store";
import { DEFAULT_CUSTOM_BOOKING_CHANNELS } from "@/lib/catalog/custom-booking-channels";
import { BUILT_IN_COUNTRY_COVERS } from "@/lib/catalog/country-covers";
import { after } from "next/server";
import { ensureCountryCovers } from "@/lib/server/country-cover-auto";
import { softTimeout } from "@/lib/server/soft-timeout";
import type { CachedPublicRead } from "@/lib/server/public-data-cache";
import { staticHomepageAirports } from "@/lib/server/homepage";
import { bookingCountsByPickupIata } from "@/lib/server/airport-popularity";
import { airportCountryIso2, findSearchPlace } from "@/lib/catalog/search-places";
import { airportCardLinkLabel, popularCardHeadings } from "@/lib/seo/location-link-label";
import { carsInPlaceLabels } from "@/lib/i18n/place-phrase";
import { readPreferences } from "@/lib/server/preferences";
import { getCrossBorderReturnPlaces } from "@/lib/server/cross-border-returns";
import { popularPlacesListName } from "@/lib/seo/home-seo";
import { buildPlacesItemListJsonLd } from "@/lib/seo/json-ld";
const DATA_WAIT_MS = 700;
/**
 * Below-fold sections stream after the hero, so a longer wait here does not
 * block the first paint. Giving up at ~1s was swapping in the built-in
 * Unsplash category/airport cards ("old version") on a cold Neon.
 */
const SECTION_WAIT_MS = 900;
/** Admin-saved homepage cards only — wait for Neon; never show the built-in set. */
const SAVED_CARDS_WAIT_MS = 6000;

/** Fresh value, else this instance's last good one, else `fallback`. */
function readOr<T>(read: CachedPublicRead<T>, fallback: T, ms: number): Promise<T> {
  return softTimeout(read(), read.peek() ?? fallback, ms);
}

/** Saved cards; the built-in ones only when nothing was ever loaded on this server. */
async function savedOrStatic<T>(read: CachedPublicRead<T[]>, fallback: () => T[], ms: number): Promise<T[]> {
  const rows = await readOr(read, [], ms);
  return rows.length ? rows : (read.peek() ?? fallback());
}

/** Like savedOrStatic, but never substitutes the stock Unsplash cards. */
async function savedCardsOnly<T>(read: CachedPublicRead<T[]>, ms: number): Promise<T[]> {
  const rows = await readOr(read, [], ms);
  if (rows.length) return rows;
  const peek = read.peek();
  return peek?.length ? peek : [];
}

/** Hero shown in the first bytes, before any data: the photo is the LCP and must not wait. */
export function HomeHeroPlaceholder() {
  return (
    <HomeHeroWithIndividualBooking
      airports={[]}
      channels={DEFAULT_CUSTOM_BOOKING_CHANNELS}
      popularIatas={[]}
      countryCovers={BUILT_IN_COUNTRY_COVERS}
    />
  );
}

/** The hero placeholder is already on screen, so waiting longer here delays nothing visible. */
const HERO_PLACES_WAIT_MS = 700;

export async function HomeHeroSection() {
  const [options, bookingChannels, popularAirports, cachedCovers, crossBorderReturns] = await Promise.all([
    readOr(cachedSearchDeliveryAirports, [], HERO_PLACES_WAIT_MS),
    readOr(cachedCustomBookingChannels, DEFAULT_CUSTOM_BOOKING_CHANNELS, DATA_WAIT_MS),
    savedOrStatic(cachedHomepageAirports, staticHomepageAirports, DATA_WAIT_MS),
    readOr(cachedCountryCovers, BUILT_IN_COUNTRY_COVERS, DATA_WAIT_MS),
    // Prefer a real map even if slow; the hero also refreshes this on the client.
    softTimeout(getCrossBorderReturnPlaces(), { returns: {}, fees: {} }, Math.max(HERO_PLACES_WAIT_MS, 2500)),
  ]);
  // A map cached before a built-in cover was added would hide that country's photo.
  const countryCovers = { ...BUILT_IN_COUNTRY_COVERS, ...cachedCovers };
  const missingCovers = [
    ...new Set(options.map((o) => String(o.countryIso2 || "").toUpperCase()).filter(Boolean)),
  ].filter((iso) => !countryCovers[iso]);
  if (missingCovers.length) after(() => ensureCountryCovers(missingCovers));
  return (
    <HomeHeroWithIndividualBooking
      airports={options}
      channels={bookingChannels}
      popularIatas={popularAirports.map((a) => a.iata)}
      countryCovers={countryCovers}
      crossBorderReturns={crossBorderReturns}
    />
  );
}


/** Light block shown while one below-fold section loads, so the page never shows a blank white gap. */
function SectionSkeleton({ className = "h-72" }: { className?: string }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6" aria-hidden>
      <div className={`w-full animate-pulse rounded-2xl bg-slate-200/60 ${className}`} />
    </div>
  );
}

/**
 * Below-fold sections. Each loads in its own Suspense boundary, so static blocks show at once
 * and one slow database read can no longer hold the whole page blank.
 */
export function HomeBelowFold() {
  return (
    <>
      <HomeValueStrip />
      <HomeActionCards />
      <Suspense fallback={<SectionSkeleton className="h-96" />}>
        <HomePopularAirportsSection />
      </Suspense>
      <Suspense fallback={<SectionSkeleton />}>
        <HomeCategoriesSection />
      </Suspense>
      <Suspense fallback={null}>
        <HomeToursSection />
      </Suspense>
      <Suspense fallback={<SectionSkeleton />}>
        <HomeInfoSections />
      </Suspense>
      <HomePartnerCta />
    </>
  );
}

/** Only the current language and English go to the client; the full 14-language map was ~170 KB of page data. */
function pickLocales(map: Record<string, string>, locale: string): Record<string, string> {
  const picked: Record<string, string> = {};
  if (map.en) picked.en = map.en;
  if (map[locale]) picked[locale] = map[locale];
  return picked;
}

async function HomePopularAirportsSection() {
  const [options, popularAirports, airportsLayout, bookingCounts, { locale }] = await Promise.all([
    readOr(cachedSearchDeliveryAirports, [], SECTION_WAIT_MS),
    savedCardsOnly(cachedHomepageAirports, SAVED_CARDS_WAIT_MS),
    readOr(cachedPopularAirportsLayout, "grid" as const, SECTION_WAIT_MS),
    softTimeout(bookingCountsByPickupIata(), new Map<string, number>(), 800),
    readPreferences(),
  ]);

  // Popular airport cards: most booked first, then the larger fleet, then the admin's order.
  const carCountByIata = new Map(options.map((o) => [o.iata.toUpperCase(), o.carCount ?? 0]));
  const rankedAirports = popularAirports
    .map((airport, index) => ({ airport, index }))
    .sort((a, b) => {
      const iataA = a.airport.iata.toUpperCase();
      const iataB = b.airport.iata.toUpperCase();
      return (
        (bookingCounts.get(iataB) ?? 0) - (bookingCounts.get(iataA) ?? 0) ||
        (carCountByIata.get(iataB) ?? 0) - (carCountByIata.get(iataA) ?? 0) ||
        a.index - b.index
      );
    })
    .map(({ airport }) => airport);

  const placesJsonLd = buildPlacesItemListJsonLd(
    popularPlacesListName(locale),
    popularAirports.map((a) => ({
      name: airportCardLinkLabel(a.iata, locale),
      path: airportLandingHref(a.iata, locale),
    })),
  );

  return (
    <>
      {popularAirports.length ? <JsonLd data={placesJsonLd} /> : null}
      <PopularAirports
        layout={airportsLayout}
        airports={rankedAirports.map((a, index) => ({
          iata: a.iata,
          name: airportCardLinkLabel(a.iata, "en"),
          city: findSearchPlace(a.iata)?.cityName || a.iata,
          image: a.imageUrl,
          rank: index + 1,
          headings: pickLocales(popularCardHeadings(a.iata), locale),
          actions: pickLocales(carsInPlaceLabels(findSearchPlace(a.iata)?.cityName || a.iata), locale),
          countryIso2: airportCountryIso2(a.iata),
        }))}
      />
    </>
  );
}

async function HomeCategoriesSection() {
  const categories = await savedCardsOnly(cachedHomepageCategories, SAVED_CARDS_WAIT_MS);
  return (
    <CategorySlider
      categories={categories.map((c) => ({
        id: c.id,
        slug: c.slug,
        name: c.name,
        details: c.details,
        imageUrl: c.imageUrl,
      }))}
    />
  );
}

async function HomeToursSection() {
  const featuredTours = await loadHomeFeaturedTours(3).catch(() => []);
  return <HomeFeaturedTours tours={featuredTours} />;
}

async function HomeInfoSections() {
  const [infoContent, googleReviews] = await Promise.all([
    readOr(cachedHomepageInfoContent, defaultHomepageInfoContent(), SECTION_WAIT_MS),
    readOr(cachedHomepageGoogleReviews, null, SECTION_WAIT_MS),
  ]);
  return (
    <>
      <HowItWorksPanel content={infoContent} />
      <WhyChooseUsPanel content={infoContent} />
      {googleReviews ? <GoogleReviewsCarousel {...googleReviews} /> : null}
    </>
  );
}
