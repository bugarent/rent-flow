"use client";

import { useMemo } from "react";
import { usePreferences } from "@/components/providers/preferences-context";
import type { SearchAirportOption } from "@/components/search/airport-search";
import { useHomeCountry } from "@/lib/catalog/home-country-store";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";
import { countryHeroHeadline, worldHeroHeadline } from "@/lib/seo/country-hero-headline";

/**
 * The page's h1 on the cover: "car rental at airports worldwide" until a country is picked,
 * then that country's title and its main airports.
 */
export function HeroCountryHeadline({ places }: { places: SearchAirportOption[] }) {
  const { locale } = usePreferences();
  const country = useHomeCountry();
  const activeAirports = useMemo(() => {
    const code = country.toUpperCase();
    return places
      .filter((p) => p.countryIso2?.toUpperCase() === code && p.kind === "airport")
      .map((p) => p.iata);
  }, [country, places]);

  const text = countryHeroHeadline(locale, country, activeAirports);
  const [countryTitle, ...rest] = text.split(" — ");
  // Before a country is picked: the worldwide title; Georgia's sentence stays for search engines.
  const title = country ? countryTitle : worldHeroHeadline(locale);
  const subtitle = country ? rest.join(" — ") : "";
  const worldSubtitle = country ? "" : homeMarketplaceCopy(locale).heroSubtitle;
  return (
    <div
      key={country || "world"}
      className="mx-auto mb-4 w-full text-center motion-safe:animate-[rac-fade-in_.35s_ease-out] sm:mb-5 lg:mb-6"
    >
      <p className="mx-auto mb-3 inline-flex max-w-full items-center justify-center rounded-full bg-[#15803d] px-4 py-1.5 text-center text-[11px] font-extrabold leading-snug tracking-wide text-white shadow-[0_4px_14px_rgba(21,128,61,0.35)] sm:mb-4 sm:text-sm">
        <span className="min-w-0 break-words">{homeMarketplaceCopy(locale).heroBadge}</span>
      </p>
      <h1 className="text-pretty text-white [text-shadow:0_2px_16px_rgba(2,6,23,0.55)]">
        <span className="mx-auto block max-w-4xl text-3xl font-extrabold leading-[1.12] tracking-tight sm:text-4xl lg:text-5xl">
          {title}
        </span>
        {country ? null : <span className="sr-only"> — {text}</span>}
        {subtitle ? <span className="sr-only"> — </span> : null}
        {subtitle ? (
          <span className="mx-auto mt-3 block max-w-3xl text-base font-medium leading-snug text-white sm:text-lg">
            {subtitle}
          </span>
        ) : null}
      </h1>
      {worldSubtitle ? (
        <p className="mx-auto mt-3 max-w-3xl text-base font-medium leading-snug text-white [text-shadow:0_1px_10px_rgba(2,6,23,0.6)] sm:text-lg">
          {worldSubtitle}
        </p>
      ) : null}
    </div>
  );
}