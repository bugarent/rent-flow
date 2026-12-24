import "server-only";

import { publicListingStatusWhere, publicPartnerWhere } from "@/lib/cars/listing-visibility";
import { resolveEffectiveCategorySlug } from "@/lib/cars/listing-filter-match";
import type { Locale } from "@/lib/i18n/config";
import { knownText } from "@/lib/i18n/known-record-text";
import { htmlSitemapCopy } from "@/lib/seo/html-sitemap-copy";
import {
  countryDisplayName,
  listSeoLocations,
  locationLandingCopy,
  seoLandingPath,
  type SeoLocation,
} from "@/lib/seo/location-landings";
import { isSeoLandingLocale } from "@/lib/seo/location-landing-path";
import { softTimeout } from "@/lib/server/soft-timeout";

export type HtmlSitemapLink = { href: string; label: string };

export type HtmlSitemapGroup = {
  heading: string;
  links: HtmlSitemapLink[];
};

export type HtmlSitemapData = {
  airports: HtmlSitemapGroup[];
  cities: HtmlSitemapGroup[];
  cars: HtmlSitemapGroup[];
};

type CarRow = {
  id: string;
  make: string;
  model: string;
  year: number;
  title: string;
  categorySlug: string | null;
  description: string;
};

function locationLabel(location: SeoLocation, locale: Locale): string {
  return locationLandingCopy(location, locale).anchor || location.placeName || location.code;
}

function groupLocations(locations: SeoLocation[], locale: Locale): HtmlSitemapGroup[] {
  const seoLocale = isSeoLandingLocale(locale) ? locale : "en";
  const byCountry = new Map<string, SeoLocation[]>();
  for (const location of locations) {
    const key = location.countryIso2 || "ZZ";
    const list = byCountry.get(key) || [];
    list.push(location);
    byCountry.set(key, list);
  }
  return [...byCountry.entries()]
    .sort((a, b) =>
      (countryDisplayName(a[0], locale) || a[0]).localeCompare(countryDisplayName(b[0], locale) || b[0]),
    )
    .map(([iso2, rows]) => ({
      heading: countryDisplayName(iso2, locale) || iso2,
      links: rows
        .slice()
        .sort((a, b) => locationLabel(a, locale).localeCompare(locationLabel(b, locale)))
        .map((row) => ({
          href: seoLandingPath(seoLocale, row.slug),
          label: locationLabel(row, locale),
        })),
    }));
}

async function loadPublicCars(): Promise<CarRow[]> {
  const cars: CarRow[] = [];
  const seen = new Set<string>();
  try {
    const { prisma } = await import("@/lib/prisma");
    const rows = await prisma.car.findMany({
      where: { ...publicListingStatusWhere, partner: publicPartnerWhere },
      select: {
        id: true,
        make: true,
        model: true,
        year: true,
        title: true,
        categorySlug: true,
        description: true,
      },
      orderBy: [{ make: "asc" }, { model: "asc" }],
      take: 2000,
    });
    for (const row of rows) {
      seen.add(row.id);
      cars.push({
        id: row.id,
        make: row.make,
        model: row.model,
        year: row.year,
        title: row.title,
        categorySlug: row.categorySlug,
        description: row.description || "",
      });
    }
  } catch {
    /* file listings below */
  }
  try {
    const { isPublicFileCar, listFileCars } = await import("@/lib/server/partner-cars-store");
    for (const car of await listFileCars()) {
      if (!isPublicFileCar(car) || seen.has(car.id)) continue;
      seen.add(car.id);
      cars.push({
        id: car.id,
        make: car.make,
        model: car.model,
        year: car.year,
        title: car.title,
        categorySlug: car.categorySlug,
        description: car.description || "",
      });
    }
  } catch {
    /* optional */
  }
  return cars;
}

function carLabel(car: CarRow): string {
  const name = `${car.make} ${car.model}`.trim() || car.title || car.id;
  return car.year ? `${name} ${car.year}` : name;
}

export async function loadHtmlSitemap(locale: Locale): Promise<HtmlSitemapData> {
  const copy = htmlSitemapCopy(locale);
  const [locations, categories, cars] = await Promise.all([
    softTimeout(listSeoLocations(), [], 8000),
    softTimeout(
      import("@/lib/server/homepage-categories-store").then((m) => m.listHomepageCategories()),
      [],
      4000,
    ),
    softTimeout(loadPublicCars(), [], 12000),
  ]);

  const filterCategories = categories
    .filter((category) => category.isActive !== false)
    .map((category) => ({
      slug: category.slug,
      name: category.name,
      mappedModels: category.mappedModels ?? [],
    }));

  const carsBySlug = new Map<string, CarRow[]>();
  for (const car of cars) {
    const slug =
      resolveEffectiveCategorySlug(
        {
          make: car.make,
          model: car.model,
          categorySlug: car.categorySlug,
          categoryLabel: null,
          description: car.description,
        },
        filterCategories,
      ) || "";
    const list = carsBySlug.get(slug) || [];
    list.push(car);
    carsBySlug.set(slug, list);
  }

  const carGroups: HtmlSitemapGroup[] = [];
  for (const category of filterCategories) {
    const rows = carsBySlug.get(category.slug);
    if (!rows?.length) continue;
    carGroups.push({
      heading: knownText(locale, category.name),
      links: rows.map((car) => ({
        href: `/cars/${encodeURIComponent(car.id)}`,
        label: carLabel(car),
      })),
    });
    carsBySlug.delete(category.slug);
  }
  const leftover = [...carsBySlug.values()].flat();
  if (leftover.length) {
    carGroups.push({
      heading: copy.otherCars,
      links: leftover.map((car) => ({
        href: `/cars/${encodeURIComponent(car.id)}`,
        label: carLabel(car),
      })),
    });
  }

  return {
    airports: groupLocations(
      locations.filter((row) => row.kind === "airport"),
      locale,
    ),
    cities: groupLocations(
      locations.filter((row) => row.kind === "city"),
      locale,
    ),
    cars: carGroups,
  };
}
