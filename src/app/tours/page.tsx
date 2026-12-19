import type { Metadata } from "next";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";
import { tourCardSrc } from "@/lib/tours/tour-card-src";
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

export default async function ToursPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string; date?: string }>;
}) {
  // `?place=` redirects are handled in middleware (real HTTP 308 before streaming).
  const [{ date }] = await Promise.all([searchParams, readPreferences()]);
  const clean = cleanDate(date);
  const catalog = await loadToursCatalog();
  const preload = catalog.places.slice(0, 4).map((place) => tourCardSrc(place.imageUrl)).filter(Boolean);

  return (
    <>
      {preload.map((href) => (
        <link key={href} rel="preload" as="image" href={href} />
      ))}
      <ToursExplorer
        key={`all-${clean}`}
        places={catalog.places}
        activePlace={null}
        tours={[]}
        unknownPlace={false}
        date={clean}
        reviewTotals={catalog.reviewTotals}
      />
    </>
  );
}
