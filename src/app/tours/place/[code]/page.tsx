import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";
import { findTourPlace, tourPlacePath } from "@/lib/tours/tour-public-paths";
import { tourPlaceDescription, tourPlaceHeading } from "@/lib/tours/tours-page-copy";

export const dynamic = "force-dynamic";

function cleanDate(raw: string | undefined) {
  const value = String(raw || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

async function loadPlace(code: string) {
  const catalog = await loadToursCatalog();
  const place = findTourPlace(catalog.places, code);
  if (!place) return null;
  const tours = catalog.tours.filter((tour) => tour.placeCodes.some((item) => place.keys.includes(item)));
  return { catalog, place, tours };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ date?: string }>;
}): Promise<Metadata> {
  const [{ code }, query, { locale }] = await Promise.all([params, searchParams, readPreferences()]);
  const loaded = await loadPlace(decodeURIComponent(code));
  if (!loaded) notFound();
  const path = tourPlacePath(loaded.place.code);
  const city = loaded.place.label;
  const empty = loaded.tours.length === 0;
  return buildPageMetadata({
    title: tourPlaceHeading(locale, city),
    description: tourPlaceDescription(locale, city, loaded.place.country),
    path,
    canonicalPath: path,
    locale,
    // Empty shells and date filters must not consume crawl budget.
    noIndex: empty || Boolean(cleanDate(query.date)),
  });
}

export default async function TourPlacePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const [{ code }, query, { locale }] = await Promise.all([params, searchParams, readPreferences()]);
  const loaded = await loadPlace(decodeURIComponent(code));
  if (!loaded) notFound();
  const date = cleanDate(query.date);
  if (code !== loaded.place.code) {
    permanentRedirect(
      `${tourPlacePath(loaded.place.code)}${date ? `?date=${encodeURIComponent(date)}` : ""}`,
    );
  }
  return (
    <ToursExplorer
      places={loaded.catalog.places}
      activePlace={loaded.place}
      tours={loaded.tours}
      unknownPlace={false}
      date={date}
      documentHeading={tourPlaceHeading(locale, loaded.place.label)}
      reviewTotals={loaded.place.reviews}
    />
  );
}
