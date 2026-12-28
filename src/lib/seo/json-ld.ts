import { SEO_SITE_NAME, SITE_DOMAIN, SUPPORT_EMAIL } from "@/lib/brand";
import { BRAND_LOGO_PNG, BRAND_SHARE_IMAGE } from "@/lib/brand-logo";
import { SITE_URL, absoluteUrl } from "@/lib/seo/config";
import { LOCALES } from "@/lib/i18n/config";

/** Alternate spellings; primary `name` stays "Rent Airport Cars" (SEO_SITE_NAME). */
const BRAND_ALTERNATES = ["RentAirportCars"];

export type LocalBusinessContact = {
  phone?: string;
  email?: string;
  address?: string;
};

/** Organization + AutoRental (CarRental); areaServed is filled from Neon when available. */
export type AggregateRatingInput = {
  ratingValue: number;
  reviewCount: number;
};

export type AreaServedJsonLd =
  | { "@type": "Country"; name: string }
  | { "@type": "Airport"; name: string; iataCode?: string }
  | {
      "@type": "City";
      name: string;
      containedInPlace?: { "@type": "Country"; name: string };
    };

const DEFAULT_AREA_SERVED: AreaServedJsonLd[] = [
  { "@type": "Country", name: "Georgia" },
  { "@type": "Airport", name: "Kutaisi International Airport", iataCode: "KUT" },
  { "@type": "Airport", name: "Tbilisi International Airport", iataCode: "TBS" },
  { "@type": "Airport", name: "Batumi International Airport", iataCode: "BUS" },
];

export function buildLocalBusinessJsonLd(
  contact?: LocalBusinessContact,
  aggregateRating?: AggregateRatingInput | null,
  opts?: {
    areaServed?: AreaServedJsonLd[];
    currenciesAccepted?: string;
    description?: string;
  },
) {
  const telephone = contact?.phone?.trim() || undefined;
  const email = contact?.email?.trim() || SUPPORT_EMAIL;
  const street = contact?.address?.trim() || undefined;
  const rating =
    aggregateRating &&
    Number.isFinite(aggregateRating.ratingValue) &&
    aggregateRating.ratingValue > 0 &&
    Number.isFinite(aggregateRating.reviewCount) &&
    aggregateRating.reviewCount > 0
      ? {
          "@type": "AggregateRating",
          ratingValue: Number(aggregateRating.ratingValue.toFixed(1)),
          reviewCount: Math.round(aggregateRating.reviewCount),
          bestRating: 5,
          worstRating: 1,
        }
      : undefined;
  const areaServed =
    opts?.areaServed && opts.areaServed.length ? opts.areaServed : DEFAULT_AREA_SERVED;
  const countries = areaServed.filter((row) => row["@type"] === "Country").map((row) => row.name);
  const description =
    opts?.description?.trim() ||
    (countries.length
      ? `Airport and city car rental across ${countries.slice(0, 8).join(", ")}${countries.length > 8 ? " and more" : ""}. Verified partners, transparent pricing and delivery.`
      : "Airport car rental with verified partners, transparent pricing and airport delivery.");

  return {
    "@context": "https://schema.org",
    "@type": ["AutoRental", "Organization", "LocalBusiness", "CarRental"],
    "@id": `${SITE_URL}/#organization`,
    name: SEO_SITE_NAME,
    alternateName: BRAND_ALTERNATES,
    url: SITE_URL,
    logo: absoluteUrl(BRAND_LOGO_PNG),
    image: absoluteUrl(BRAND_SHARE_IMAGE),
    description,
    email,
    ...(telephone ? { telephone } : {}),
    priceRange: "$$",
    currenciesAccepted: opts?.currenciesAccepted?.trim() || "EUR, USD, GBP, GEL",
    paymentAccepted: "Credit Card, PayPal",
    areaServed,
    address: {
      "@type": "PostalAddress",
      addressCountry: "GE",
      addressLocality: "Kutaisi",
      ...(street ? { streetAddress: street } : {}),
    },
    geo: {
      "@type": "GeoCoordinates",
      latitude: 42.1767,
      longitude: 42.4826,
    },
    ...(rating ? { aggregateRating: rating } : {}),
    sameAs: [`https://${SITE_DOMAIN}`],
  };
}

/** Per city/airport/country landing: AutoRental + LocalBusiness with optional AggregateOffer. */
export function buildLocationAutoRentalJsonLd(input: {
  name: string;
  description: string;
  url: string;
  image?: string | null;
  telephone?: string | null;
  email?: string | null;
  addressLocality?: string;
  addressCountry?: string;
  latitude?: number | null;
  longitude?: number | null;
  areaServed: AreaServedJsonLd | AreaServedJsonLd[];
  currenciesAccepted?: string;
  priceCurrency?: string;
  lowPriceEur?: number | null;
  offerCount?: number | null;
  openingHours?: string[] | null;
}) {
  const image = input.image
    ? input.image.startsWith("http")
      ? input.image
      : absoluteUrl(input.image)
    : absoluteUrl(BRAND_SHARE_IMAGE);
  const low =
    input.lowPriceEur != null && Number.isFinite(input.lowPriceEur) && input.lowPriceEur > 0
      ? Number(input.lowPriceEur).toFixed(2)
      : undefined;
  const count =
    input.offerCount != null && Number.isFinite(input.offerCount) && input.offerCount > 0
      ? Math.round(input.offerCount)
      : undefined;
  const telephone = input.telephone?.trim() || undefined;
  const email = input.email?.trim() || SUPPORT_EMAIL;
  const hours = (input.openingHours || []).map((h) => h.trim()).filter(Boolean);
  const priceCurrency = input.priceCurrency?.trim() || "EUR";

  return {
    "@context": "https://schema.org",
    "@type": ["AutoRental", "LocalBusiness", "CarRental"],
    name: input.name,
    description: input.description,
    url: input.url,
    image,
    logo: absoluteUrl(BRAND_LOGO_PNG),
    email,
    ...(telephone ? { telephone } : {}),
    priceRange: "$$",
    currenciesAccepted: input.currenciesAccepted?.trim() || "EUR, USD, GBP, GEL",
    paymentAccepted: "Credit Card, PayPal",
    areaServed: input.areaServed,
    address: {
      "@type": "PostalAddress",
      ...(input.addressLocality ? { addressLocality: input.addressLocality } : {}),
      ...(input.addressCountry ? { addressCountry: input.addressCountry } : {}),
    },
    ...(input.latitude != null &&
    input.longitude != null &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude)
      ? {
          geo: {
            "@type": "GeoCoordinates",
            latitude: input.latitude,
            longitude: input.longitude,
          },
        }
      : {}),
    ...(hours.length ? { openingHours: hours } : {}),
    ...(low || count
      ? {
          makesOffer: {
            "@type": "AggregateOffer",
            priceCurrency,
            ...(low ? { lowPrice: low } : {}),
            ...(count ? { offerCount: count } : {}),
            availability: "https://schema.org/InStock",
            url: input.url,
          },
        }
      : {}),
    parentOrganization: { "@id": `${SITE_URL}/#organization` },
  };
}

export function buildWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SEO_SITE_NAME,
    alternateName: BRAND_ALTERNATES,
    url: `${SITE_URL}/`,
    inLanguage: [...LOCALES],
    publisher: { "@id": `${SITE_URL}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/cars?pickup={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildServiceJsonLd(opts?: {
  areaServed?: AreaServedJsonLd[];
  description?: string;
  name?: string;
}) {
  const areaServed =
    opts?.areaServed && opts.areaServed.length
      ? opts.areaServed
      : ([{ "@type": "Country", name: "Georgia" }] as AreaServedJsonLd[]);
  return {
    "@context": "https://schema.org",
    "@type": "Service",
    name: opts?.name?.trim() || "Airport and city car rental",
    serviceType: "Car rental",
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed,
    description:
      opts?.description?.trim() ||
      "Self-drive car rental with airport and city delivery from verified partners.",
    url: SITE_URL,
  };
}

/** Homepage "popular airports and places" cards as an ItemList of their airport pages. */
export function buildPlacesItemListJsonLd(name: string, items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: absoluteUrl(item.path),
    })),
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; path: string }>, id?: string) {
  const list = items
    .map((item) => ({ name: item.name.trim(), path: item.path }))
    .filter((item) => item.name && item.path);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    ...(id ? { "@id": id } : {}),
    itemListElement: list.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** WebPage node that points at the breadcrumb and FAQ on the same URL. Not a second FAQPage. */
export function buildWebPageJsonLd(input: {
  name: string;
  description: string;
  url: string;
  locale?: string;
  breadcrumbId?: string;
  faqId?: string;
}) {
  const name = input.name.trim();
  const description = input.description.trim();
  return {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${input.url}#webpage`,
    url: input.url,
    ...(name ? { name } : {}),
    ...(description ? { description } : {}),
    inLanguage: input.locale || "en",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    ...(input.breadcrumbId ? { breadcrumb: { "@id": input.breadcrumbId } } : {}),
    ...(input.faqId ? { mainEntity: { "@id": input.faqId } } : {}),
  };
}

export function buildProductVehicleJsonLd(input: {
  id: string;
  name: string;
  description: string;
  image?: string | null;
  priceEur?: number | null;
  brand?: string;
  model?: string;
  url: string;
  /** ISO date (YYYY-MM-DD); defaults to ~30 days out. */
  priceValidUntil?: string;
}) {
  const image = input.image
    ? input.image.startsWith("http")
      ? input.image
      : absoluteUrl(input.image)
    : absoluteUrl(BRAND_LOGO_PNG);
  const price =
    input.priceEur != null && Number.isFinite(Number(input.priceEur))
      ? Number(input.priceEur).toFixed(2)
      : undefined;
  const validUntil =
    input.priceValidUntil ||
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  return {
    "@context": "https://schema.org",
    "@type": ["Product", "Car"],
    name: input.name,
    description: input.description,
    image,
    brand: input.brand
      ? { "@type": "Brand", name: input.brand }
      : undefined,
    model: input.model,
    sku: input.id,
    url: input.url,
    offers: {
      "@type": "Offer",
      url: input.url,
      priceCurrency: "EUR",
      ...(price ? { price } : {}),
      priceValidUntil: validUntil,
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/UsedCondition",
      seller: { "@id": `${SITE_URL}/#organization` },
    },
  };
}

/** ItemList of Product/Offer nodes for a location or search results page. */
export function buildVehicleOffersItemListJsonLd(
  name: string,
  items: Array<{
    id: string;
    name: string;
    description?: string;
    image?: string | null;
    priceEur?: number | null;
    brand?: string;
    model?: string;
    path: string;
  }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: buildProductVehicleJsonLd({
        id: item.id,
        name: item.name,
        description: item.description || item.name,
        image: item.image,
        priceEur: item.priceEur,
        brand: item.brand,
        model: item.model,
        url: absoluteUrl(item.path),
      }),
    })),
  };
}

export function buildFaqPageJsonLd(
  faqs: Array<{ question: string; answer: string }>,
  id?: string,
) {
  const seen = new Set<string>();
  const mainEntity = [];
  for (const faq of faqs) {
    const question = faq.question.trim();
    const answer = faq.answer.trim();
    if (!question || !answer || seen.has(question)) continue;
    seen.add(question);
    mainEntity.push({
      "@type": "Question",
      name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    });
  }
  if (!mainEntity.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    ...(id ? { "@id": id } : {}),
    mainEntity,
  };
}
