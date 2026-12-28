import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourBookingFlow } from "@/components/tours/tour-booking-flow";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { getCatalogTour } from "@/lib/server/tour-listings-store";
import { getTourReviewSummary, listPublishedTourReviews } from "@/lib/server/tour-reviews-store";
import { readPreferences } from "@/lib/server/preferences";
import { tourCardSrc } from "@/lib/tours/tour-card-src";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string; place?: string }>;
}): Promise<Metadata> {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const tour = await getCatalogTour(slug);
  // notFound() here so crawlers get HTTP 404 instead of a soft-200 shell.
  if (!tour) notFound();
  const { locale } = await readPreferences();
  const dated = /^\d{4}-\d{2}-\d{2}$/.test(String(query.date || "").trim());
  return buildPageMetadata({
    title: `${tour.title} · €${tour.priceEur}`,
    description: tour.summary,
    path: `/tours/${tour.slug}`,
    canonicalPath: `/tours/${tour.slug}`,
    locale,
    noIndex: dated,
  });
}

export default async function TourDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string; place?: string }>;
}) {
  const [{ slug }, query, { locale }] = await Promise.all([params, searchParams, readPreferences()]);
  const tour = await getCatalogTour(slug);
  if (!tour) notFound();
  const requestedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(query.date || "")) ? String(query.date) : "";
  const { earliestTourBookingDate, tourDateHasBookableStart } = await import("@/lib/tours/tour-booking-window");
  const date =
    requestedDate && tourDateHasBookableStart(requestedDate, tour.timeslots, tour.countryIso2, Boolean(tour.guestChoosesTime))
      ? requestedDate
      : earliestTourBookingDate(tour.timeslots, tour.countryIso2, new Date(), Boolean(tour.guestChoosesTime));
  const place = String(query.place || "").trim();
  const { tourStartPriceEurForTour } = await import("@/lib/server/tour-start-prices");
  const { getTourBookingSettings, partnerTourDiscountPercent } = await import(
    "@/lib/server/tour-booking-settings-store"
  );
  const [reviewSummary, reviews, startPriceEur, tourBookingSettings] = await Promise.all([
    getTourReviewSummary(tour.slug),
    listPublishedTourReviews(tour.slug),
    tourStartPriceEurForTour(tour, place ? [place] : []),
    getTourBookingSettings(),
  ]);
  const hero = tourCardSrc(tour.imageUrls[0]);
  return (
    <>
      {hero ? <link rel="preload" as="image" href={hero} /> : null}
    <TourBookingFlow
      tour={tour}
      locale={locale}
      initialDate={date}
      startPriceEur={startPriceEur}
      startPlace={place}
      depositPercent={tourBookingSettings.depositPercent}
      siteDiscountPercent={tourBookingSettings.siteDiscountPercent}
      partnerDiscountPercent={partnerTourDiscountPercent(tourBookingSettings, [tour.partnerCode])}
      reviewSummary={reviewSummary}
      reviews={reviews}
    />
    </>
  );
}
