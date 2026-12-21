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
      className="mx-auto mb-3 w-full px-1 text-center motion-safe:animate-[rac-fade-in_.35s_ease-out] sm:mb-4"
    >
      <h1 className="text-pretty text-white [text-shadow:0_2px_14px_rgba(2,6,23,0.55)]">
        <span className="block text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">
          {title}
        </span>
        {country ? null : <span className="sr-only"> — {text}</span>}
        {subtitle ? <span className="sr-only"> — </span> : null}
        {subtitle ? (
          <span className="mt-1.5 block text-sm font-medium leading-snug text-white/90 sm:text-base">
            {subtitle}
          </span>
        ) : null}
      </h1>
      {worldSubtitle ? (
        <p className="mx-auto mt-2 max-w-2xl text-sm font-medium leading-snug text-white/90 [text-shadow:0_1px_10px_rgba(2,6,23,0.6)] sm:text-base">
          {worldSubtitle}
        </p>
      ) : null}
    </div>
  );
}
