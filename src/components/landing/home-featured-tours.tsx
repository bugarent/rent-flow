"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { HomeSectionHeading } from "@/components/landing/home-section-heading";
import { usePreferences } from "@/components/providers/preferences-context";
import { TourCardImage } from "@/components/tours/tour-card-image";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";

type Theme = "mountain" | "nature" | "guided" | "adventure";

const THEME_TILES: ReadonlyArray<{ key: Theme; image: string }> = [
  { key: "mountain", image: "/images/tours/tour-hike.webp" },
  { key: "nature", image: "/images/tours/tour-relax.card.webp" },
  { key: "guided", image: "/images/tours/cover-city.webp" },
  { key: "adventure", image: "/images/tours/tour-jeep.card.webp" },
];

const cardClass =
  "group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-[#1d6fe8]/40 hover:shadow-md";

/** Featured tours & experiences: always the four themed tiles. */
export function HomeFeaturedTours() {
  const { dictionary, locale } = usePreferences();
  const copy = homeMarketplaceCopy(locale);
  const home = dictionary.home;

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
          {THEME_TILES.map(({ key, image }) => {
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
          })}
        </ul>
      </div>
    </section>
  );
}
