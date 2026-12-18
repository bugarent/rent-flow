import { Suspense } from "react";
import type { Metadata } from "next";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { ToursPageSkeleton } from "@/components/tours/tours-page-skeleton";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { normalizeLocationCode } from "@/lib/catalog/search-places";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";
import { toursHeroSubtitle, toursHeroTitle } from "@/lib/tours/tours-page-copy";

export const dynamic = "force-dynamic";

function cleanDate(raw: string | undefined) {
  const value = String(raw || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return buildPageMetadata({
    title: toursHeroTitle(locale),
    description: toursHeroSubtitle(locale),
    path: "/tours",
    locale,
  });
}

async function ToursWithCatalog({ requested, date }: { requested: string; date: string }) {
  const catalog = await loadToursCatalog();
  const activePlace = requested
    ? catalog.places.find((card) => card.code === requested || card.keys.includes(requested)) ?? null
    : null;
  const tours = activePlace
    ? catalog.tours.filter((tour) => tour.placeCodes.some((code) => activePlace.keys.includes(code)))
    : [];

  return (
    <ToursExplorer
      key={`${requested || "all"}-${date}`}
      places={catalog.places}
      activePlace={activePlace}
      tours={tours}
      unknownPlace={Boolean(requested) && !activePlace}
      date={date}
    />
  );
}

export default async function ToursPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string; date?: string }>;
}) {
  const [{ place, date }, { locale }] = await Promise.all([searchParams, readPreferences()]);
  const requested = normalizeLocationCode(place || "").toUpperCase();
  const clean = cleanDate(date);

  return (
    <Suspense fallback={<ToursPageSkeleton locale={locale} />}>
      <ToursWithCatalog requested={requested} date={clean} />
    </Suspense>
  );
}
