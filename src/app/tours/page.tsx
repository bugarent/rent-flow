import { Suspense } from "react";
import type { Metadata } from "next";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { ToursPageSkeleton } from "@/components/tours/tours-page-skeleton";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";
import { toursPageDescription, toursPageTitle } from "@/lib/tours/tours-page-copy";

export const dynamic = "force-dynamic";

function cleanDate(raw: string | undefined) {
  const value = String(raw || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}): Promise<Metadata> {
  const [{ date }, { locale }] = await Promise.all([searchParams, readPreferences()]);
  const title = toursPageTitle(locale);
  return buildPageMetadata({
    title,
    description: toursPageDescription(locale),
    path: "/tours",
    locale,
    image: "/images/tours/tour-cover.webp?v=7",
    imageAlt: title,
    // Date-only query variants stay noindex; place= is redirected in middleware.
    noIndex: Boolean(cleanDate(date)),
  });
}

async function ToursHub({ date }: { date: string }) {
  const catalog = await loadToursCatalog();
  return (
    <ToursExplorer
      key={`all-${date}`}
      places={catalog.places}
      activePlace={null}
      tours={[]}
      unknownPlace={false}
      date={date}
      reviewTotals={catalog.reviewTotals}
    />
  );
}

export default async function ToursPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string; date?: string }>;
}) {
  // `?place=` redirects are handled in middleware (real HTTP 308 before streaming).
  const [{ date }, { locale }] = await Promise.all([searchParams, readPreferences()]);
  const clean = cleanDate(date);

  return (
    <Suspense fallback={<ToursPageSkeleton locale={locale} />}>
      <ToursHub date={clean} />
    </Suspense>
  );
}
