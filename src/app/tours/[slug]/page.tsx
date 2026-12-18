import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourBookingFlow } from "@/components/tours/tour-booking-flow";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { getCatalogTour } from "@/lib/server/tour-listings-store";
import { getTourReviewSummary, listPublishedTourReviews } from "@/lib/server/tour-reviews-store";
import { readPreferences } from "@/lib/server/preferences";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string }>;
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
  searchParams: Promise<{ date?: string }>;
}) {
  const [{ slug }, query, { locale }] = await Promise.all([params, searchParams, readPreferences()]);
  const tour = await getCatalogTour(slug);
  if (!tour) notFound();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(query.date || "")) ? String(query.date) : "";
  const [reviewSummary, reviews] = await Promise.all([
    getTourReviewSummary(tour.slug),
    listPublishedTourReviews(tour.slug),
  ]);
  return (
    <TourBookingFlow
      tour={tour}
      locale={locale}
      initialDate={date}
      reviewSummary={reviewSummary}
      reviews={reviews}
    />
  );
}
