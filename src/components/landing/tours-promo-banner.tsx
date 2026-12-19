"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePreferences } from "@/components/providers/preferences-context";

const ALT: Record<string, string> = {
  en: "Hikers on a rocky mountain trail above a green alpine valley",
  ka: "მოლაშქრეები კლდოვან მთის ბილიკზე, მწვანე ალპური ხეობის თავზე",
  ru: "Туристы на каменистой горной тропе над зелёной альпийской долиной",
};

/**
 * Category cards use a 16/10 photo plus title and CTA chrome.
 * These heights follow that card so the tours banner stays the same size
 * on phone, tablet and desktop without extra vertical space.
 */
const BANNER_HEIGHT =
  "h-[calc((100vw-2rem)*10/16+7.625rem)] sm:h-[calc(((min(100vw-2rem,72rem)-1.25rem)/2)*10/16+8rem)] lg:h-[calc(((min(100vw-2rem,72rem)-4.5rem)/4)*10/16+8.0625rem)]";

/** One tours strip between the hero search and the car categories. */
export function ToursPromoBanner() {
  const { dictionary, locale } = usePreferences();
  const title = dictionary.home.toursPromoTitle;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#tours") return;
    const node = document.getElementById("tours");
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <section
      id="tours"
      className="relative w-full min-w-0 scroll-mt-16 overflow-x-clip bg-gradient-to-b from-slate-50 to-white px-4 py-5 sm:scroll-mt-24 sm:py-6"
    >
      <div className="mx-auto w-full max-w-6xl">
        <h2 className="mb-3 text-xl font-extrabold leading-snug text-[#0b1f4b] sm:mb-4 sm:text-2xl">{title}</h2>

        <Link
          href="/tours"
          prefetch={false}
          className="group relative block overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8]"
        >
          <span className={`relative block w-full overflow-hidden ${BANNER_HEIGHT}`}>
            <picture>
              <source srcSet="/images/tours/tour-hike.avif" type="image/avif" />
              <img
                src="/images/tours/tour-hike.webp"
                alt={ALT[locale] ?? ALT.en}
                width={960}
                height={720}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover object-[center_42%]"
              />
            </picture>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071426]/62 via-[#071426]/28 to-[#071426]/8"
            />
            <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:p-5">
              <span className="max-w-2xl text-sm font-medium leading-relaxed text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] sm:text-base">
                {dictionary.home.toursPromoBody}
              </span>
              <span className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-[#1d6fe8] px-4 text-sm font-extrabold text-white shadow-sm group-hover:bg-[#1558c0]">
                {dictionary.home.toursPromoCta}
              </span>
            </span>
          </span>
        </Link>
      </div>
    </section>
  );
}
