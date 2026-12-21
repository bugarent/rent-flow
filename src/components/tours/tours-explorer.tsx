"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin, Search } from "lucide-react";
import { TourCardImage } from "@/components/tours/tour-card-image";
import { TourReviewCountLine, tourReviewPageLine } from "@/components/tours/tour-review-counts";
import { ToursBanner } from "@/components/tours/tours-banner";
import { usePreferences } from "@/components/providers/preferences-context";
import { prefetchFullRoute, useIntentPrefetch } from "@/lib/client/prefetch-route";
import { placeLabel, regionName } from "@/lib/i18n/place-label";
import { tourFill, tourUi } from "@/lib/tours/tour-ui";
import { toursCatalogHeading, toursHeroImageAlt, toursHeroSubtitle, toursHeroTitle } from "@/lib/tours/tours-page-copy";
import type { PublicTourOffer, TourPlaceCard, TourReviewCounts } from "@/lib/tours/tours-catalog";
import { tourPlacePath } from "@/lib/tours/tour-public-paths";
import { earliestTourSearchDate, isTourSearchDateOpen } from "@/lib/tours/tour-booking-window";
import { tourPerPersonPriceLabel, tourScheduleDayLabel } from "@/lib/tours/tour-story";
import {
  formatTourEuro,
  tourPeopleForStartPrice,
  tourPerPersonWithStart,
  tourStartShareEur,
} from "@/lib/tours/tour-start-price";
import { worldCountryName } from "@/lib/catalog/world-countries";

const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#1d6fe8] focus:ring-2 focus:ring-[#1d6fe8]/20";

function tourCountLabel(locale: string, count: number) {
  if (count <= 0) return tourUi(locale, "No tours yet", "ტურები ჯერ არ არის", "Туров пока нет");
  if (locale === "ka") return count === 1 ? "1 ტური" : `${count} ტური`;
  if (locale === "ru") {
    const n = count % 100;
    const n10 = n % 10;
    const word = n10 === 1 && n !== 11 ? "тур" : n10 >= 2 && n10 <= 4 && (n < 12 || n > 14) ? "тура" : "туров";
    return `${count} ${word}`;
  }
  if (count === 1) return tourUi(locale, "1 tour", "1 ტური", "1 тур");
  return tourFill(tourUi(locale, "{n} tours", "{n} ტური", "{n} туров"), { n: count });
}

export function ToursExplorer({
  places,
  activePlace,
  tours,
  unknownPlace,
  date,
  documentHeading,
  reviewTotals,
}: {
  places: TourPlaceCard[];
  activePlace: TourPlaceCard | null;
  tours: PublicTourOffer[];
  unknownPlace: boolean;
  date: string;
  /** Unique H1 for destination landing pages (`/tours/place/[code]`). */
  documentHeading?: string;
  reviewTotals?: TourReviewCounts;
}) {
  const router = useRouter();
  const prefetch = useIntentPrefetch();
  const { dictionary, locale, formatPrice } = usePreferences();
  const [place, setPlace] = useState(activePlace?.code || "");
  const [tripDate, setTripDate] = useState(date);
  const [minDate, setMinDate] = useState("");
  const showingOffers = Boolean(activePlace) || unknownPlace;

  const placeName = (card: TourPlaceCard) => placeLabel(locale, card.label);
  const countryName = (card: TourPlaceCard) =>
    regionName(locale, card.countryIso2, card.country || worldCountryName(card.countryIso2));

  const hrefFor = (code: string, nextDate = tripDate) => {
    if (code) {
      const base = tourPlacePath(code);
      return nextDate ? `${base}?date=${encodeURIComponent(nextDate)}` : base;
    }
    return nextDate ? `/tours?date=${encodeURIComponent(nextDate)}` : "/tours";
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const nextDate = tripDate && isTourSearchDateOpen(tripDate) ? tripDate : "";
    router.push(hrefFor(place, nextDate));
  };

  const otherPlaces = places.filter((card) => card.code !== activePlace?.code);

  useEffect(() => {
    const earliest = earliestTourSearchDate();
    setMinDate(earliest);
    setTripDate((current) => (current && current < earliest ? "" : current));
  }, []);

  useEffect(() => {
    const warm = () => {
      // Cars switch: have the car search page ready before the first click.
      prefetchFullRoute(router, "/");
      if (activePlace) {
        for (const tour of tours.slice(0, 8)) {
          if (tour.slug) prefetchFullRoute(router, `/tours/${tour.slug}`);
        }
        return;
      }
      for (const card of places.slice(0, 8)) {
        prefetchFullRoute(router, tourPlacePath(card.code));
      }
    };
    const id = window.setTimeout(warm, 0);
    return () => window.clearTimeout(id);
  }, [activePlace, places, router, tours]);

  return (
    <div className="min-w-0 bg-white">
      <ToursBanner imageAlt={toursHeroImageAlt(locale)}>
        <h1 className="max-w-3xl text-2xl font-extrabold leading-tight text-white [text-shadow:0_2px_10px_rgba(2,6,23,0.65)] sm:text-3xl md:text-4xl">
          {documentHeading || toursHeroTitle(locale)}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/95 [text-shadow:0_1px_6px_rgba(2,6,23,0.7)] sm:text-base">
          {toursHeroSubtitle(locale)}
        </p>
      </ToursBanner>

      <form
        onSubmit={submit}
        className="relative z-10 -mt-24 mx-auto grid w-[calc(100%-2rem)] max-w-3xl grid-cols-1 gap-3 rounded-2xl border-2 border-[#0b1f4b] bg-white p-3 shadow-xl min-[769px]:-mt-16 min-[769px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] min-[769px]:items-end min-[769px]:p-4"
      >
          <div className="flex w-full items-center justify-center gap-3 min-[769px]:col-span-3">
            <Link
              href="/"
              {...prefetch("/")}
              className="box-border inline-flex min-h-11 w-[45%] max-w-[45%] min-w-0 items-center justify-center truncate rounded-lg border border-[#0b1f4b] bg-[#0b1f4b]/85 px-3 text-[13px] font-extrabold tracking-wide text-white hover:bg-[#0b1f4b]"
            >
              {dictionary.home.searchModeCars}
            </Link>
            <span
              aria-current="page"
              className="box-border inline-flex min-h-11 w-[45%] max-w-[45%] min-w-0 items-center justify-center truncate rounded-lg border border-[#15803d] bg-[#15803d] px-3 text-[13px] font-extrabold tracking-wide text-white"
            >
              {dictionary.home.searchModeTours}
            </span>
          </div>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">{dictionary.home.tourDestination}</span>
            <select
              value={place}
              onChange={(event) => setPlace(event.target.value)}
              className={fieldClass}
              aria-label={dictionary.home.tourDestination}
            >
              <option value="">
                {tourUi(locale, "All destinations", "ყველა მიმართულება", "Все направления")}
              </option>
              {places.map((card) => (
                <option key={card.code} value={card.code}>
                  {placeName(card)}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">{dictionary.home.tourDate}</span>
            <input
              type="date"
              min={minDate || undefined}
              value={tripDate}
              onChange={(event) => {
                const next = event.target.value;
                if (minDate && next && next < minDate) {
                  setTripDate(minDate);
                  return;
                }
                setTripDate(next);
              }}
              className={fieldClass}
              aria-label={dictionary.home.tourDate}
            />
          </label>
          <button
            type="submit"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#15803d] px-4 text-sm font-extrabold uppercase tracking-wide text-white shadow-[0_3px_10px_rgba(21,128,61,0.28)] hover:bg-[#166534]"
          >
            <Search className="h-4 w-4" aria-hidden />
            {dictionary.home.tourSearchCta}
          </button>
      </form>

      <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-5 sm:pb-8 sm:pt-6">
        {showingOffers ? (
          <div className="min-w-0">
            <Link
              href={tripDate ? `/tours?date=${encodeURIComponent(tripDate)}` : "/tours"}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#1d6fe8]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {tourUi(locale, "All destinations", "ყველა მიმართულება", "Все направления")}
            </Link>
            <h2 className="mt-3 text-xl font-extrabold text-[#0b1f4b] sm:text-2xl">
              {activePlace
                ? placeName(activePlace)
                : tourUi(locale, "This destination is not available", "ეს მიმართულება ჯერ არ არის გააქტიურებული", "Это направление пока не включено")}
            </h2>
            <TourReviewCountLine locale={locale} reviews={activePlace?.reviews} className="mt-1 text-sm" />
            {tripDate ? (
              <p className="mt-1 text-sm font-semibold text-slate-500">
                {dictionary.home.tourDate}: {tripDate}
              </p>
            ) : null}

            {tours.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center">
                <p className="text-sm leading-relaxed text-slate-600">
                  {tourUi(
                    locale,
                    "No tours are published for this place yet. Open another active destination.",
                    "ამ ადგილას ტური ჯერ არ გამოქვეყნებულა. გახსენით სხვა აქტიური მიმართულება.",
                    "Для этого места туры ещё не опубликованы. Откройте другое активное направление.",
                  )}
                </p>
                {otherPlaces.length ? (
                  <ul className="mt-4 flex flex-wrap justify-center gap-2">
                    {otherPlaces.map((card) => (
                      <li key={card.code}>
                        <Link
                          href={hrefFor(card.code)}
                          className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-[#0b1f4b]"
                        >
                          {placeName(card)}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {tours.map((tour) => {
                  const startPrice =
                    activePlace && tour.startPricesEur
                      ? tour.startPricesEur[activePlace.code] ||
                        activePlace.keys.map((key) => tour.startPricesEur?.[key]).find((value) => value && value > 0) ||
                        0
                      : 0;
                  const people = tourPeopleForStartPrice(tour.minPeople);
                  const baseEur =
                    typeof tour.priceEur === "number" && tour.priceEur > 0
                      ? tour.priceEur
                      : typeof tour.priceFromEur === "number" && tour.priceFromEur > 0
                        ? tour.priceFromEur
                        : 0;
                  const shownEur = startPrice > 0 && baseEur > 0 ? tourPerPersonWithStart(baseEur, startPrice, people) : baseEur;
                  const euro =
                    typeof tour.priceEur === "number" && tour.priceEur > 0
                      ? formatTourEuro(shownEur || tour.priceEur)
                      : "";
                  const price =
                    !euro && shownEur > 0
                      ? formatPrice(shownEur)
                      : "";
                  const priceLabel = euro
                    ? tourPerPersonPriceLabel(locale, euro)
                    : price
                      ? tour.pricePerPerson
                        ? tourPerPersonPriceLabel(locale, price)
                        : dictionary.home.toursFromPrice.replace("{price}", price)
                      : "";
                  const startLabel =
                    startPrice > 0
                      ? tourFill(
                          tourUi(
                            locale,
                            "Transfer {fee} · +{share} per person for {people}",
                            "ტრანსფერი {fee} · +{share} ერთ ადამიანზე {people}-ზე",
                            "Трансфер {fee} · +{share} за человека при {people}",
                          ),
                          {
                            fee: formatTourEuro(startPrice),
                            share: formatTourEuro(tourStartShareEur(startPrice, people)),
                            people,
                          },
                        )
                      : "";
                  const dateQuery = tripDate ? `date=${encodeURIComponent(tripDate)}` : "";
                  const placeQuery = activePlace ? `place=${encodeURIComponent(activePlace.code)}` : "";
                  const query = [dateQuery, placeQuery].filter(Boolean).join("&");
                  const href = tour.slug
                    ? `/tours/${tour.slug}${query ? `?${query}` : ""}`
                    : `/cars/${encodeURIComponent(tour.id)}`;
                  return (
                    <li key={tour.id} className="min-w-0">
                      <Link
                        href={href}
                        {...prefetch(href)}
                        className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-[#1d6fe8]/40 hover:shadow-md"
                      >
                        <div className="relative aspect-[16/10] bg-slate-100">
                          <TourCardImage src={tour.imageUrl} alt={tour.title} priority />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col p-3">
                          <p className="line-clamp-2 text-base font-extrabold leading-snug text-[#0b1f4b]">
                            {tour.title}
                          </p>
                          {tour.summary ? (
                            <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-slate-600">{tour.summary}</p>
                          ) : null}
                          <TourReviewCountLine locale={locale} reviews={tour.reviews} className="mt-2" />
                          <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-xs font-bold text-slate-500">
                            <span>{tour.durationLabel || tourScheduleDayLabel(locale, tour.dayCount)}</span>
                            {priceLabel ? <span className="text-[#15803d]">{priceLabel}</span> : null}
                          </p>
                          {startLabel ? (
                            <p className="pt-1 text-xs font-bold leading-snug text-[#0b1f4b]">{startLabel}</p>
                          ) : null}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <section>
            <h2 className="text-xl font-extrabold leading-snug text-[#0b1f4b] sm:text-2xl">
              {toursCatalogHeading(locale)}
            </h2>
            {tourReviewPageLine(locale, reviewTotals) ? (
              <p className="mt-2 text-sm font-bold text-[#0b1f4b]">{tourReviewPageLine(locale, reviewTotals)}</p>
            ) : null}
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
              {tourUi(
                locale,
                "Choose a city to see its tours, priced in euro.",
                "აირჩიეთ ქალაქი და ნახეთ მისი ტურები, ფასი ევროში.",
                "Выберите город и смотрите его туры — цены в евро.",
              )}
            </p>
            {places.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm leading-relaxed text-slate-600">
                {tourUi(
                  locale,
                  "No tour destination is active yet.",
                  "ტურის მიმართულება ჯერ არც ერთ პარტნიორს არ აქვს გააქტიურებული.",
                  "Пока ни один партнёр не включил направление для туров.",
                )}
              </p>
            ) : (
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {places.map((card, index) => (
                  <li key={card.code} className="min-w-0">
                    <Link
                      href={hrefFor(card.code)}
                      {...prefetch(hrefFor(card.code))}
                      className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-[#1d6fe8]/40 hover:shadow-md"
                    >
                      <div className="relative aspect-[16/10] bg-slate-100">
                        <TourCardImage src={card.imageUrl} alt={placeName(card)} priority={index < 8} />
                      </div>
                      <div className="flex min-w-0 flex-col p-3">
                        <p className="flex items-start gap-1.5 text-base font-extrabold leading-snug text-[#0b1f4b]">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#1d6fe8]" aria-hidden />
                          <span className="min-w-0 break-words">{placeName(card)}</span>
                        </p>
                        <p className="mt-1 text-sm text-slate-500">{countryName(card)}</p>
                        <p className="mt-2 text-sm font-bold text-[#15803d]">{tourCountLabel(locale, card.tourCount)}</p>
                        <TourReviewCountLine locale={locale} reviews={card.reviews} className="mt-1" />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
