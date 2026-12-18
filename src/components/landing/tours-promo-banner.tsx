"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Compass } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";

const PANELS = [
  {
    key: "canyon",
    webp: "/images/tours/tour-home-canyon.webp",
    avif: "/images/tours/tour-home-canyon.avif",
  },
  {
    key: "jeep",
    webp: "/images/tours/tour-home-4x4.webp",
    avif: "/images/tours/tour-home-4x4.avif",
  },
  {
    key: "excursion",
    webp: "/images/tours/tour-home-excursion.webp",
    avif: "/images/tours/tour-home-excursion.avif",
  },
  {
    key: "relax",
    webp: "/images/tours/tour-home-relax.webp",
    avif: "/images/tours/tour-home-relax.avif",
  },
] as const;

const PANEL_ALT: Record<string, Record<(typeof PANELS)[number]["key"], string>> = {
  en: {
    canyon: "Turquoise river winding through a sunlit red canyon",
    jeep: "Open-top 4x4 with travelers on a green mountain track",
    excursion: "Guided hiking group above a turquoise alpine lake",
    relax: "Hammock between olive trees above a quiet turquoise cove",
  },
  ka: {
    canyon: "ფირუზისფერი მდინარე მზიან წითელ კანიონში",
    jeep: "ღია 4x4 მოგზაურებით მწვანე მთის გზაზე",
    excursion: "გიდიანი ლაშქრობა ფირუზისფერ ალპურ ტბასთან",
    relax: "ჰამაკი ზეთისხილებს შორის მშვიდ ყურესთან",
  },
  ru: {
    canyon: "Бирюзовая река в солнечном красном каньоне",
    jeep: "Открытый внедорожник с путешественниками на горной дороге",
    excursion: "Группа на пешей экскурсии над бирюзовым озером",
    relax: "Гамак между оливами над тихой бирюзовой бухтой",
  },
};

/** One tours strip between the hero search and the car categories. */
export function ToursPromoBanner() {
  const { dictionary, locale } = usePreferences();
  const title = dictionary.home.toursPromoTitle;
  const alts = PANEL_ALT[locale] ?? PANEL_ALT.en;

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
        <div className="mb-3 max-w-3xl sm:mb-4">
          <div className="mb-1.5 inline-flex items-center gap-2 text-[#1d6fe8]">
            <Compass className="h-4 w-4 shrink-0" aria-hidden />
            <span className="text-xs font-bold uppercase tracking-wide">{dictionary.home.tours}</span>
          </div>
          <h2 className="text-xl font-extrabold leading-snug text-[#0b1f4b] sm:text-2xl">{title}</h2>
          <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-700 sm:text-base">
            {dictionary.home.toursPromoBody}
          </p>
        </div>

        <Link
          href="/tours"
          className="group grid grid-cols-2 overflow-hidden rounded-2xl shadow-sm ring-1 ring-black/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8] lg:grid-cols-4"
        >
          {PANELS.map((panel) => (
            <span key={panel.key} className="relative block aspect-[3/4] min-w-0 overflow-hidden">
              <picture>
                <source srcSet={panel.avif} type="image/avif" />
                <img
                  src={panel.webp}
                  alt={alts[panel.key]}
                  width={800}
                  height={1067}
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </picture>
            </span>
          ))}
        </Link>
      </div>
    </section>
  );
}
