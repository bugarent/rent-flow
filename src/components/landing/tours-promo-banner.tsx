"use client";

import Link from "next/link";
import { useEffect } from "react";
import { usePreferences } from "@/components/providers/preferences-context";

const ALT: Record<string, string> = {
  en: "Hiker with a backpack on a mountain trail above a green valley",
  ka: "მოლაშქრე ზურგჩანთით მთის ბილიკზე, მწვანე ხეობის თავზე",
  ru: "Турист с рюкзаком на горной тропе над зелёной долиной",
};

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
        <div className="mb-3 max-w-3xl sm:mb-4">
          <h2 className="text-xl font-extrabold leading-snug text-[#0b1f4b] sm:text-2xl">{title}</h2>
          <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700 sm:text-base">
            {dictionary.home.toursPromoBody}
          </p>
        </div>

        <Link
          href="/tours"
          prefetch={false}
          className="group block overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8]"
        >
          <span className="relative block aspect-[16/10] w-full overflow-hidden sm:aspect-[21/9]">
            <picture>
              <source srcSet="/images/tours/tour-hike.avif" type="image/avif" />
              <img
                src="/images/tours/tour-hike.webp"
                alt={ALT[locale] ?? ALT.en}
                width={1200}
                height={800}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover object-[center_40%]"
              />
            </picture>
          </span>
        </Link>
        <Link
          href="/tours"
          prefetch={false}
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1d6fe8] px-4 text-sm font-extrabold text-white hover:bg-[#1558c0]"
        >
          {dictionary.home.toursPromoCta}
        </Link>
      </div>
    </section>
  );
}
