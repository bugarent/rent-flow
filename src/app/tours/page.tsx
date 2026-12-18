import type { Metadata } from "next";
import { ToursExplorer } from "@/components/tours/tours-explorer";
import { uiText } from "@/lib/i18n/ui-text";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { normalizeLocationCode } from "@/lib/catalog/search-places";
import { loadToursCatalog } from "@/lib/server/tours-page";
import { readPreferences } from "@/lib/server/preferences";

export const dynamic = "force-dynamic";

function cleanDate(raw: string | undefined) {
  const value = String(raw || "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return buildPageMetadata({
    title: uiText(
      locale,
      "Tours, Day Trips & Activities – Book Top Local Experiences",
      "ტურები, ექსკურსიები და აქტივობები – დაჯავშნეთ საუკეთესო მარშრუტები ონლაინ",
      "Туры, экскурсии и активности — бронируйте лучшие маршруты онлайн",
    ),
    description: uiText(
      locale,
      "Choose a destination and a date, or browse popular tours and local activities.",
      "აირჩიეთ მიმართულება და თარიღი, ან გაეცანით პოპულარულ ტურებსა და ადგილობრივ აქტივობებს.",
      "Выберите направление и дату или посмотрите популярные туры и местные активности.",
    ),
    path: "/tours",
    locale,
  });
}

export default async function ToursPage({
  searchParams,
}: {
  searchParams: Promise<{ place?: string; date?: string }>;
}) {
  const [{ place, date }, catalog] = await Promise.all([searchParams, loadToursCatalog()]);
  const requested = normalizeLocationCode(place || "").toUpperCase();
  const activePlace = requested
    ? catalog.places.find((card) => card.code === requested || card.keys.includes(requested)) ?? null
    : null;
  const tours = activePlace
    ? catalog.tours.filter((tour) => tour.placeCodes.some((code) => activePlace.keys.includes(code)))
    : [];

  return (
    <ToursExplorer
      key={`${requested || "all"}-${cleanDate(date)}`}
      places={catalog.places}
      activePlace={activePlace}
      tours={tours}
      unknownPlace={Boolean(requested) && !activePlace}
      date={cleanDate(date)}
    />
  );
}
