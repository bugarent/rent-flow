"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Compass } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";
import { SiteImage } from "@/components/ui/site-image";

const TOUR_BANNERS = [
  {
    key: "mountain" as const,
    href: "/tours",
    image: "/images/tours/tour-hike.webp",
  },
  {
    key: "nature" as const,
    href: "/tours",
    image: "/images/tours/tour-cave.webp",
  },
  {
    key: "guided" as const,
    href: "/tours",
    image: "/images/tours/tour-jeep.webp",
  },
  {
    key: "adventure" as const,
    href: "/tours",
    image: "/images/tours/tour-active.webp",
  },
] as const;

/** Compact tours promo between hero search and car categories — 4 thematic SEO banners. */
export function ToursPromoBanner() {
  const { dictionary } = usePreferences();
  const title = dictionary.home.toursPromoTitle;
  const body = dictionary.home.toursPromoBody;
  const banners = dictionary.home.toursPromoBanners;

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
      <div className="mx-auto w-full max-w-6xl">
        <div className="mb-3 sm:mb-4">
          <div className="mb-1.5 inline-flex items-center gap-2 text-[#1d6fe8]">
            <Compass className="h-4 w-4 shrink-0" aria-hidden />
            <span className="text-[11px] font-bold uppercase tracking-wide">{dictionary.home.tours}</span>
          </div>
          <h2 className="max-w-3xl text-lg font-extrabold leading-snug text-[#0b1f4b] sm:text-xl">
            {title}
          </h2>
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-slate-600">{body}</p>
        </div>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-4">
          {TOUR_BANNERS.map((banner) => {
            const copy = banners[banner.key];
            return (
              <li key={banner.key} className="min-w-0">
                <Link
                  href={banner.href}
                  className="group relative block aspect-[4/5] w-full overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/5 transition hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8]"
                >
                  <SiteImage
                    src={banner.image}
                    alt={copy.alt}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition duration-500 group-hover:scale-[1.03]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/15"
                    aria-hidden
                  />
                  <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 p-3.5 sm:p-4">
                    <h3 className="text-base font-extrabold leading-snug text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.55)] sm:text-[1.05rem]">
                      {copy.title}
                    </h3>
                    <p className="text-xs font-medium leading-snug text-white/90 [text-shadow:0_1px_2px_rgba(0,0,0,0.45)] sm:text-[13px]">
                      {copy.subtitle}
                    </p>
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
