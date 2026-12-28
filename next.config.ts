import type { NextConfig } from "next";

/** SEO HTML stays uncached in the browser. Netlify may keep a copy for a day, per language and currency. */
const SEO_CDN_HEADERS = [
  {
    key: "Cache-Control",
    value: "private, no-cache, no-store, max-age=0, must-revalidate",
  },
  {
    key: "Netlify-CDN-Cache-Control",
    value: "public, s-maxage=86400, stale-while-revalidate=604800, durable",
  },
  { key: "Netlify-Vary", value: "cookie=rac_locale|rac_currency" },
  { key: "Netlify-Cache-Tag", value: "public-pages" },
];

const SEO_LANDING_LOCALES = [
  "en",
  "ka",
  "ru",
  "pl",
  "de",
  "es",
  "fr",
  "it",
  "nl",
  "tr",
  "ar",
  "zh",
  "ko",
  "th",
] as const;

/** Booking links carry these. A car page with any of them must not share the clean-URL cache. */
const CAR_BOOKING_QUERY_KEYS = [
  "startDate",
  "endDate",
  "pickup",
  "dropoff",
  "pickupAddress",
  "dropoffAddress",
] as const;

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The CDN shares one HTML copy across user agents, so link-preview tags and
  // favicons must always be in <head> rather than streamed into <body>.
  htmlLimitedBots: /.*/,
  async redirects() {
    return [
      { source: "/login", destination: "/", permanent: false },
      { source: "/adminoperations", destination: "/admin505", permanent: true },
      { source: "/adminoperations/:path*", destination: "/admin505/:path*", permanent: true },
      { source: "/business-partnership", destination: "/partnership", permanent: true },
      // Retired logo addresses now serve the active logo.
      { source: "/logo.png", destination: "/brand/rac-com-logo.png", permanent: true },
      { source: "/icon.png", destination: "/brand/rac-com-icon-192.png", permanent: true },
      { source: "/brand/logo-mark.png", destination: "/brand/rac-com-logo.png", permanent: true },
      { source: "/brand/logo-mark.webp", destination: "/brand/rac-com-logo.webp", permanent: true },
      { source: "/images/brand-logo.jpg", destination: "/brand/rac-com-logo.png", permanent: true },
      { source: "/brand/rac-logo.png", destination: "/brand/rac-com-logo.png", permanent: true },
      { source: "/brand/rac-logo.webp", destination: "/brand/rac-com-logo.webp", permanent: true },
      { source: "/brand/rac-logo-192.png", destination: "/brand/rac-com-icon-192.png", permanent: true },
      { source: "/brand/rac-favicon-192.png", destination: "/brand/rac-com-icon-192.png", permanent: true },
      { source: "/brand/rac-icon-48.png", destination: "/brand/rac-com-icon-48.png", permanent: true },
      { source: "/brand/rac-icon-96.png", destination: "/brand/rac-com-icon-96.png", permanent: true },
      { source: "/brand/rac-favicon-48.png", destination: "/brand/rac-com-icon-48.png", permanent: true },
      { source: "/brand/rac-favicon-96.png", destination: "/brand/rac-com-icon-96.png", permanent: true },
      { source: "/brand/rac-share.jpg", destination: "/brand/rac-com-share.jpg", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Homepage HTML: the edge keeps a fresh copy for a minute per language/currency
        // cookie, then may serve that copy for a day while the server wakes up. A save
        // purges the tag (lib/server/edge-cache), so a content edit does not wait out
        // the day. Browsers still get no-store; RSC navigation requests are not cached.
        source: "/",
        missing: [{ type: "header", key: "rsc" }],
        headers: [
          {
            key: "Netlify-CDN-Cache-Control",
            value: "public, s-maxage=60, stale-while-revalidate=86400, durable",
          },
          { key: "Netlify-Vary", value: "cookie=rac_locale|rac_currency" },
          { key: "Netlify-Cache-Tag", value: "public-pages" },
        ],
      },
      {
        source: "/sitemap-html",
        missing: [{ type: "header", key: "rsc" }],
        headers: SEO_CDN_HEADERS,
      },
      {
        source: "/airport/:iata",
        missing: [{ type: "header", key: "rsc" }],
        headers: SEO_CDN_HEADERS,
      },
      ...SEO_LANDING_LOCALES.map((locale) => ({
        source: `/${locale}/:seoLanding`,
        missing: [{ type: "header" as const, key: "rsc" }],
        headers: SEO_CDN_HEADERS,
      })),
      {
        // Clean /cars/:id only. Query URLs are the booking flow and stay uncached.
        source: "/cars/:id",
        missing: [
          { type: "header", key: "rsc" },
          ...CAR_BOOKING_QUERY_KEYS.map((key) => ({ type: "query" as const, key })),
        ],
        headers: [
          ...SEO_CDN_HEADERS.filter((header) => header.key !== "Netlify-Vary"),
          { key: "Netlify-Vary", value: "cookie=rac_locale|rac_currency, query" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  serverExternalPackages: ["@prisma/client", "prisma", "sharp", "nodemailer", "cloudinary"],
  transpilePackages: ["@bankofgeorgia/bog-payments-web-sdk"],
  experimental: {
    // Hover-prefetched pages (prices, availability) are reused for at most 60 s.
    // Dynamic pages stay uncached so partners and admins always see their saves.
    staleTimes: { static: 60 },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    // The last width becomes the <img src>. 3840 made every card refetch a huge file.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    localPatterns: [{ pathname: "/uploads/**" }, { pathname: "/images/**" }],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
};

export default nextConfig;
