"use client";

import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { HomeSectionHeading } from "@/components/landing/home-section-heading";
import { usePreferences } from "@/components/providers/preferences-context";
import { TourCardImage } from "@/components/tours/tour-card-image";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";
import type { HomeFeaturedTour } from "@/lib/server/home-featured-tours";
import { tourPerPersonPriceLabel, tourScheduleDayLabel } from "@/lib/tours/tour-story";
import { formatTourEuro } from "@/lib/tours/tour-start-price";

type Theme = "mountain" | "nature" | "guided" | "adventure";

/** Themed stand-ins shown until the first published tours are available. */
const THEME_TILES: ReadonlyArray<{ key: Theme; image: string }> = [
  { key: "mountain", image: "/images/tours/tour-hike.webp" },
  { key: "nature", image: "/images/tours/tour-relax.card.webp" },
  { key: "guided", image: "/images/tours/cover-city.webp" },
  { key: "adventure", image: "/images/tours/tour-jeep.card.webp" },
];

const cardClass =
  "group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-[#1d6fe8]/40 hover:shadow-md";

function TourCard({ tour, locale }: { tour: HomeFeaturedTour; locale: string }) {
  const days = tour.durationLabel || tourScheduleDayLabel(locale, tour.dayCount);
  return (
    <Link href={tour.href} className={cardClass}>
      <div className="relative aspect-[16/10] bg-slate-100">
        <TourCardImage src={tour.imageUrl} alt={tour.title} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <h3 className="line-clamp-2 break-words text-lg font-bold leading-snug text-[#0b1f4b]">{tour.title}</h3>
        {tour.summary ? (
          <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-slate-600">{tour.summary}</p>
        ) : null}
        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-4 text-sm font-semibold">
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Clock className="h-4 w-4" aria-hidden />
            {days}
          </span>
          {tour.priceEur ? (
            <span className="text-[#15803d]">{tourPerPersonPriceLabel(locale, formatTourEuro(tour.priceEur))}</span>
          ) : null}
        </p>
      </div>
    </Link>
  );
}

/** Featured tours & experiences: real published tours when present, themed tiles otherwise. */
export function HomeFeaturedTours({ tours }: { tours: HomeFeaturedTour[] }) {
  const { dictionary, locale } = usePreferences();
  const copy = homeMarketplaceCopy(locale);
  const home = dictionary.home;
  const themed = tours.length === 0;

  return (
    <section id="featured-tours" className="scroll-mt-24 bg-white px-3 py-10 sm:px-4 sm:py-14">
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <HomeSectionHeading
          eyebrow={copy.toursEyebrow}
          title={copy.toursTitle}
          subtitle={copy.toursSubtitle}
          action={
            <Link
              href="/tours"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#1d6fe8] px-4 text-sm font-bold text-[#1d6fe8] hover:bg-[#1d6fe8] hover:text-white"
            >
              {copy.toursViewAll}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
            </Link>
          }
        />
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4 lg:gap-6">
          {themed
            ? THEME_TILES.map(({ key, image }) => {
                const banner = home.toursPromoBanners[key];
                return (
                  <li key={key} className="min-w-0">
                    <Link href="/tours" className={cardClass}>
                      <div className="relative aspect-[16/10] bg-slate-100">
                        <TourCardImage src={image} alt={banner.alt} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                        <h3 className="break-words text-lg font-bold leading-snug text-[#0b1f4b]">{banner.title}</h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{banner.subtitle}</p>
                      </div>
                    </Link>
                  </li>
                );
              })
            : tours.map((tour) => (
                <li key={tour.id} className="min-w-0">
                  <TourCard tour={tour} locale={locale} />
                </li>
              ))}
          {themed ? null : (
            <li className="min-w-0">
              <Link
                href="/tours"
                className="group relative isolate flex h-full min-h-[16rem] min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#0b1f4b] p-5 text-white shadow-sm"
              >
                <picture>
                  <source srcSet="/images/tours/tour-home-adventure.avif" type="image/avif" />
                  <img
                    src="/images/tours/tour-home-adventure.webp"
                    alt=""
                    width={1280}
                    height={427}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 -z-10 h-full w-full object-cover object-[42%_82%] transition duration-500 group-hover:scale-105"
                  />
                </picture>
                <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071426]/90 via-[#071426]/45 to-[#071426]/10" />
                <span className="text-lg font-extrabold leading-snug">{home.toursPromoTitle}</span>
                <span className="mt-1 text-sm leading-snug text-white/85">{home.toursPromoBody}</span>
                <span className="mt-4 inline-flex min-h-11 w-fit items-center gap-2 rounded-lg bg-white px-4 text-sm font-bold text-[#0b1f4b]">
                  {home.toursPromoCta}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
                </span>
              </Link>
            </li>
          )}
        </ul>
      </div>
    </section>
  );
}
