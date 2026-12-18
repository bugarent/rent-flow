import { Suspense } from "react";
import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { ToursPageSkeleton } from "@/components/tours/tours-page-skeleton";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";
import { findTourPlace, tourPlacePath } from "@/lib/tours/tour-public-paths";
import { toursPageDescription, toursPageTitle } from "@/lib/tours/tours-page-copy";

export const dynamic = "force-dynamic";

function cleanDate(raw: string | undefined) {
  const value = String(raw || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  const title = toursPageTitle(locale);
  return buildPageMetadata({
    title,
    description: toursPageDescription(locale),
    path: "/tours",
    locale,
    image: "/images/tours/tour-cover.webp?v=3",
    imageAlt: title,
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
    />
  );
}

export default async function ToursPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string; date?: string }>;
}) {
  const [{ place, date }, { locale }] = await Promise.all([searchParams, readPreferences()]);
  const clean = cleanDate(date);
  const requested = String(place || "").trim();

  // Collapse noisy `?place=` URLs onto clean destination landings.
  if (requested) {
    const catalog = await loadToursCatalog();
    const active = findTourPlace(catalog.places, requested);
    if (active) {
      permanentRedirect(
        `${tourPlacePath(active.code)}${clean ? `?date=${encodeURIComponent(clean)}` : ""}`,
      );
    }
  }

  return (
    <Suspense fallback={<ToursPageSkeleton locale={locale} />}>
      <ToursHub date={clean} />
    </Suspense>
  );
}
