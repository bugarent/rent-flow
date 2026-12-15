"use client";

import { usePreferences } from "@/components/providers/preferences-context";
import type { Locale } from "@/lib/i18n/config";
import {
  isSeoLandingLocale,
  seoLandingPath,
  type SeoLandingLocale,
} from "@/lib/seo/location-landing-path";
import { DestinationSlideshow } from "@/components/seo/destination-slideshow";

function heading(locale: Locale): string {
  if (locale === "ka") return "პოპულარული მიმართულებები";
  if (locale === "ru") return "Популярные направления";
  if (locale === "pl") return "Popularne kierunki";
  if (locale === "de") return "Beliebte Ziele";
  return "Popular destinations";
}

export type PopularDestinationHomeItem = {
  slug: string;
  labels: Partial<Record<SeoLandingLocale, string>>;
};

/** Home grid: follows the live client locale so language switch does not wait on SSR. */
export function PopularDestinationsHome({ items }: { items: PopularDestinationHomeItem[] }) {
  const { locale } = usePreferences();
  const seoLocale: SeoLandingLocale = isSeoLandingLocale(locale) ? locale : "en";

  return (
    <DestinationSlideshow
      title={heading(locale)}
      items={items.map((row) => ({
        href: seoLandingPath(seoLocale, row.slug),
        label: row.labels[seoLocale] || row.labels.en || row.slug,
      }))}
    />
  );
}
