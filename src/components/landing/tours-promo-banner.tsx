"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { usePreferences } from "@/components/providers/preferences-context";
import { prefetchFullRoute } from "@/lib/client/prefetch-route";

const ALT: Record<string, string> = {
  en: "Jeep tour in the mountains beside a river rafting adventure",
  ka: "ჯიპ-ტური მთებში და მდინარეზე რაფტინგი",
  ru: "Джип-тур в горах рядом с рафтингом на реке",
};

/** Compact strip: shorter than the category cards, tall enough for copy + CTA. */
const BANNER_HEIGHT = "h-[13.25rem] sm:h-[14.25rem] lg:h-[16rem]";

/** One tours strip between the hero search and the car categories. */
export function ToursPromoBanner() {
  const router = useRouter();
  const { dictionary, locale } = usePreferences();
  const title = dictionary.home.toursPromoTitle;

  useEffect(() => {
    prefetchFullRoute(router, "/tours");
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#tours") return;
    const node = document.getElementById("tours");
    if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [router]);

  return (
    <section
      id="tours"
      className="relative w-full min-w-0 scroll-mt-16 overflow-x-clip bg-gradient-to-b from-slate-50 to-white px-4 py-5 sm:scroll-mt-24 sm:py-6"
    >
      <div className="mx-auto w-full max-w-6xl">
        <h2 className="mb-3 text-xl font-extrabold leading-snug text-[#0b1f4b] sm:mb-4 sm:text-2xl">{title}</h2>

        <Link
          href="/tours"
          onPointerEnter={() => prefetchFullRoute(router, "/tours")}
          onFocus={() => prefetchFullRoute(router, "/tours")}
          onTouchStart={() => prefetchFullRoute(router, "/tours")}
          className="group relative block overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8]"
        >
          <span className={`relative block w-full overflow-hidden ${BANNER_HEIGHT}`}>
            <picture>
              <source srcSet="/images/tours/tour-home-adventure.avif" type="image/avif" />
              <img
                src="/images/tours/tour-home-adventure.webp"
                alt={ALT[locale] ?? ALT.en}
                width={1280}
                height={427}
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover object-[42%_82%] lg:object-[center_28%]"
              />
            </picture>
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#071426]/62 via-[#071426]/28 to-[#071426]/8"
            />
            <span className="absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:p-4">
              <span className="max-w-2xl text-sm font-medium leading-snug text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] sm:leading-relaxed sm:text-base">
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
