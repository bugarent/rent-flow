"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { PopularAirportCard } from "@/lib/catalog/popular-airports";
import type { PopularAirportsLayout } from "@/lib/catalog/popular-airports-layout";
import { usePreferences } from "@/components/providers/preferences-context";
import { airportCarsLabel } from "@/lib/i18n/airport-cars-label";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";
import { CardImage } from "@/components/ui/site-image";
import { useIntentPrefetch } from "@/lib/client/prefetch-route";
import { useHomeCountry } from "@/lib/catalog/home-country-store";
import { airportLandingHref } from "@/lib/seo/airport-landing-href";

const AUTO_MS = 4000;
/** Cards visible side by side on desktop (lg grid). */
const MAX_COLUMNS = 3;
const SLIDE_MS = 650;

function AirportCard({
  airport,
  locale,
  loopCopy = false,
}: {
  airport: PopularAirportCard;
  locale: string;
  /** Duplicate slide used only for the infinite loop — hidden from assistive tech. */
  loopCopy?: boolean;
}) {
  const href = airportLandingHref(airport.iata, locale);
  const intentPrefetch = useIntentPrefetch();
  const heading = airport.headings?.[locale] || airport.headings?.en || "";
  const action =
    airport.actions?.[locale] ||
    airport.actions?.en ||
    airportCarsLabel(locale, airport.iata, airport.city);
  const imageAlt =
    heading ||
    airport.name ||
    (airport.iata ? `${airport.city} Airport (${airport.iata})` : airport.city) ||
    "Airport";
  return (
    <article
      className="flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      aria-hidden={loopCopy || undefined}
    >
      <div className="relative aspect-[16/10] w-full bg-slate-200">
        <CardImage src={airport.image} alt={imageAlt} />
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="mb-4 min-w-0 break-words text-lg font-bold text-[#0b1f4b]">
          {heading}
        </h3>
        <Link
          href={href}
          {...intentPrefetch(href)}
          tabIndex={loopCopy ? -1 : undefined}
          className="mt-auto inline-flex min-h-11 w-full items-center justify-center rounded-md bg-[#1d6fe8] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1558c0]"
        >
          {action}
        </Link>
      </div>
    </article>
  );
}

const EMPTY_COPY: Record<string, string> = {
  ka: "ამ ქვეყნისთვის პოპულარული აეროპორტები და ადგილები ჯერ არ არის დამატებული.",
  ru: "Для этой страны популярные аэропорты и места пока не добавлены.",
  en: "No popular airports or places have been added for this country yet.",
};

/**
 * Popular airports of the country picked in the homepage search (admin adds cards per
 * country). Until a country is picked, every country's cards show in the server's
 * popularity order.
 */
export function PopularAirports({
  airports,
  layout,
  defaultCountryIso2 = "",
}: {
  airports: PopularAirportCard[];
  layout?: PopularAirportsLayout;
  defaultCountryIso2?: string;
}) {
  const { dictionary, locale } = usePreferences();
  const country = (useHomeCountry() || defaultCountryIso2).toUpperCase();
  const visible = country
    ? airports.filter((airport) => (airport.countryIso2 || "").toUpperCase() === country)
    : airports;

  if (!visible.length) {
    return (
      <section id="airports" className="relative w-full min-w-0 bg-white px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="mb-6 text-2xl font-extrabold text-[#0b1f4b] sm:mb-8 sm:text-3xl">
            {dictionary.home.popularAirports}
          </h2>
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-500">
            {EMPTY_COPY[locale] ?? EMPTY_COPY.en}
          </div>
        </div>
      </section>
    );
  }
  // Keyed by country so the carousel position restarts when the visitor switches country.
  return <PopularAirportsCarousel key={country || "all"} airports={visible} layout={layout} />;
}

function PopularAirportsCarousel({
  airports,
  layout: _layout = "grid",
}: {
  airports: PopularAirportCard[];
  layout?: PopularAirportsLayout;
}) {
  const { dictionary, locale, dir } = usePreferences();
  const marketCopy = homeMarketplaceCopy(locale);
  const scroller = useRef<HTMLDivElement>(null);
  const scrolling = useRef(false);
  const [paused, setPaused] = useState(false);
  const [lead, setLead] = useState(0);
  const rtl = dir === "rtl";
  // First paint stays one copy so the homepage HTML stays small; loop clones mount after.
  const [loopReady, setLoopReady] = useState(false);
  useEffect(() => {
    setLoopReady(true);
  }, []);
  // Copies for the endless loop only when there are more cards than desktop columns;
  // otherwise exactly the admin's cards show (2 cards never turn into 3).
  const canLoop = loopReady && airports.length > MAX_COLUMNS;
  const slides = canLoop ? [...airports, ...airports, ...airports] : airports;
  const [overflowing, setOverflowing] = useState(airports.length > MAX_COLUMNS);

  const metrics = useCallback(() => {
    const node = scroller.current;
    const card = node?.querySelector("article");
    if (!node || !(card instanceof HTMLElement)) {
      return { step: 320, cycle: 320 * Math.max(airports.length, 1) };
    }
    const gap = Number.parseFloat(getComputedStyle(node).columnGap || getComputedStyle(node).gap) || 16;
    const step = card.offsetWidth + gap;
    return { step, cycle: step * airports.length };
  }, [airports.length]);

  const alignToCard = useCallback(
    (scrollLeft: number) => {
      const { cycle, step } = metrics();
      if (cycle <= 0 || step <= 0) return scrollLeft;
      let x = scrollLeft;
      const min = cycle;
      const max = cycle * 2;
      while (x >= max) x -= cycle;
      while (x < min) x += cycle;
      const index = Math.round((x - min) / step);
      return min + index * step;
    },
    [metrics],
  );

  const applyStart = useCallback(() => {
    const node = scroller.current;
    if (!node || !canLoop) return;
    node.scrollLeft = metrics().cycle;
  }, [canLoop, metrics]);

  const normalizeLoop = useCallback(() => {
    const node = scroller.current;
    if (!node || !canLoop) return;
    node.scrollLeft = alignToCard(node.scrollLeft);
  }, [alignToCard, canLoop]);

  const scrollByCard = useCallback(
    (dirStep: -1 | 1) => {
      const node = scroller.current;
      if (!node || scrolling.current) return;
      scrolling.current = true;
      const { step } = metrics();
      node.scrollBy({ left: step * dirStep * (rtl ? -1 : 1), behavior: "smooth" });
      setLead((current) =>
        canLoop
          ? (current + dirStep + airports.length) % airports.length
          : Math.min(Math.max(current + dirStep, 0), airports.length - 1),
      );
      window.setTimeout(() => {
        normalizeLoop();
        scrolling.current = false;
      }, SLIDE_MS + 50);
    },
    [airports.length, canLoop, metrics, normalizeLoop, rtl],
  );

  useLayoutEffect(() => {
    applyStart();
    const node = scroller.current;
    if (!node) return;
    const raf = window.requestAnimationFrame(() => applyStart());
    const measure = () => setOverflowing(canLoop || node.scrollWidth > node.clientWidth + 2);
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      if (scrolling.current || !canLoop) return;
      node.scrollLeft = alignToCard(node.scrollLeft);
    });
    ro.observe(node);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [alignToCard, applyStart, canLoop]);

  const [motionReady, setMotionReady] = useState(false);
  useEffect(() => {
    let timeoutId = 0;
    const start = () => {
      timeoutId = window.setTimeout(() => setMotionReady(true), 12000);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    if (!canLoop || paused || !motionReady) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;
    const id = window.setInterval(() => scrollByCard(1), AUTO_MS);
    return () => window.clearInterval(id);
  }, [canLoop, paused, scrollByCard, motionReady]);

  const arrowClass =
    "flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-[#0b1f4b] shadow-sm transition hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d6fe8]";

  return (
    <section id="airports" className="relative w-full min-w-0 overflow-x-clip bg-white px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap items-end gap-3 sm:mb-8 sm:flex-nowrap sm:gap-4">
          <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
            <p className="mb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#1d6fe8]">{marketCopy.airportsEyebrow}</p>
            <h2 className="break-words text-2xl font-extrabold leading-tight text-[#0b1f4b] sm:text-3xl">
              {dictionary.home.popularAirports}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {marketCopy.airportsSubtitle}
            </p>
          </div>
          {overflowing ? (
            <div
              className="ml-auto flex shrink-0 items-center gap-2"
              role="group"
              aria-label={dictionary.home.popularAirports}
            >
              <button type="button" aria-label="Previous airports" onClick={() => scrollByCard(-1)} className={arrowClass}>
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <button type="button" aria-label="Next airports" onClick={() => scrollByCard(1)} className={arrowClass}>
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            </div>
          ) : null}
        </div>

        <div
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div
            ref={scroller}
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
            onScroll={
              canLoop
                ? undefined
                : (event) => {
                    const step = metrics().step;
                    if (step > 0) setLead(Math.round(Math.abs(event.currentTarget.scrollLeft) / step));
                  }
            }
            className="grid grid-flow-col grid-rows-1 auto-cols-[100%] gap-4 overflow-x-auto pb-1 sm:auto-cols-[calc((100%-1.25rem)/2)] sm:gap-5 lg:auto-cols-[calc((100%-3rem)/3)] lg:gap-6 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {slides.map((airport, index) => (
              <AirportCard
                key={`${airport.iata}-${airport.rank}-${index}`}
                airport={airport}
                locale={locale}
                loopCopy={canLoop && (index < airports.length || index >= airports.length * 2)}
              />
            ))}
          </div>
        </div>

        {overflowing ? (
          <p className="mt-4 text-center text-xs font-medium text-slate-500 sm:mt-5">
            {lead + 1} / {airports.length}
          </p>
        ) : null}
      </div>
    </section>
  );
}
