"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Compass } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";
import { CardImage } from "@/components/ui/site-image";
import { tourGroupSummary, tourPerPersonPriceLabel } from "@/lib/tours/tour-story";

function tourDaysBadge(locale: string, days: number) {
  const n = Math.max(1, Math.trunc(days) || 1);
  if (locale === "ka") return `${n} დღე`;
  if (locale === "ru") {
    const mod100 = n % 100;
    const mod10 = n % 10;
    const word =
      mod10 === 1 && mod100 !== 11 ? "день" : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? "дня" : "дней";
    return `${n} ${word}`;
  }
  return n === 1 ? "1 day" : `${n} days`;
}

export type HomepageTourCard = {
  id: string;
  title: string;
  summary: string;
  dayCount: number;
  imageUrl: string;
  priceFromEur?: number | null;
  pricePerPerson?: boolean;
  groupSize?: number | null;
  minPeople?: number | null;
};

/** Compact tours promo between hero search and car categories. */
export function ToursPromoBanner({ tours }: { tours: HomepageTourCard[] }) {
  const { dictionary, locale, formatPrice } = usePreferences();
  const title = dictionary.home.toursPromoTitle;
  const body = dictionary.home.toursPromoBody;
  const cta = dictionary.home.toursPromoCta;
  const preview = tours.slice(0, 3);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#tours") return;
    const node = document.getElementById("tours");
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <section
      id="tours"
      className="relative w-full min-w-0 scroll-mt-24 overflow-x-clip bg-gradient-to-b from-slate-50 to-white px-4 py-5 sm:py-6"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 sm:gap-4 lg:flex-row lg:items-center lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="mb-1.5 inline-flex items-center gap-2 text-[#1d6fe8]">
            <Compass className="h-4 w-4 shrink-0" aria-hidden />
            <span className="text-[11px] font-bold uppercase tracking-wide">{dictionary.home.tours}</span>
          </div>
          <h2 className="text-lg font-extrabold leading-snug text-[#0b1f4b] sm:text-xl">{title}</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">{body}</p>
          <Link
            href="/tours"
            className="mt-3 inline-flex h-10 w-fit max-w-full items-center justify-center rounded-md bg-[#1d6fe8] px-4 text-sm font-bold text-white hover:bg-[#1558c0]"
          >
            {cta}
          </Link>
        </div>

        <div id="tours-preview" className="min-w-0 w-full lg:max-w-xl lg:flex-[1.1]">
          {preview.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white px-4 py-4 text-sm leading-relaxed text-slate-600 sm:py-5">
              {dictionary.home.toursEmpty}
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-2.5">
              {preview.map((tour) => {
                const price =
                  typeof tour.priceFromEur === "number" && tour.priceFromEur > 0
                    ? formatPrice(tour.priceFromEur)
                    : null;
                const people = tourGroupSummary(locale, tour.groupSize ?? null, tour.minPeople ?? null);
                const priceLabel =
                  price && tour.pricePerPerson
                    ? tourPerPersonPriceLabel(locale, price)
                    : price
                      ? dictionary.home.toursFromPrice.replace("{price}", price)
                      : "";
                return (
                  <li key={tour.id} className="min-w-0">
                    <Link
                      href={`/cars/${encodeURIComponent(tour.id)}`}
                      className="flex h-full min-w-0 items-stretch gap-3 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-[#1d6fe8]/40 hover:shadow-md sm:flex-col sm:gap-0"
                    >
                      <div className="relative h-14 w-20 shrink-0 bg-slate-100 sm:aspect-[16/10] sm:h-auto sm:w-full">
                        <CardImage src={tour.imageUrl} alt={tour.title} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-center py-1.5 pe-3 sm:p-2.5">
                        <p className="line-clamp-2 text-sm font-bold leading-snug text-[#0b1f4b]">{tour.title}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500">
                          <span>{tourDaysBadge(locale, tour.dayCount)}</span>
                          {people ? <span>{people}</span> : null}
                          {priceLabel ? <span className="text-[#15803d]">{priceLabel}</span> : null}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
