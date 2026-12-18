import type { Metadata } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import { BootSplash } from "@/components/layout/boot-splash";
import { RouteLoadingIndicator } from "@/components/layout/route-loading-indicator";
import { PressFeedback } from "@/components/layout/press-feedback";
import { Geist, Geist_Mono, Inter, Noto_Sans_Georgian, Noto_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/app-providers";
import { PublicShell } from "@/components/layout/public-shell";
import { JsonLd } from "@/components/seo/json-ld";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { SEO_SITE_NAME } from "@/lib/brand";
import { formatFooterAddress } from "@/lib/catalog/footer-contact";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { readPreferences } from "@/lib/server/preferences";
import { cachedFooterContact, cachedFxRates } from "@/lib/server/public-page-data";
import { isRtl } from "@/lib/i18n/config";
import { SITE_URL, PRIMARY_KEYWORDS } from "@/lib/seo/config";
import { isAdminPath, isBusinessPartnerPath, isPartnerPath } from "@/lib/routes";
import { buildPageMetadata } from "@/lib/seo/metadata";
import {
  buildLocalBusinessJsonLd,
  buildServiceJsonLd,
  buildWebSiteJsonLd,
} from "@/lib/seo/json-ld";
import { getPageSeo } from "@/lib/seo/pages";
import { PopularDestinations } from "@/components/seo/popular-destinations";

async function PopularDestinationsFooter({ locale }: { locale: Awaited<ReturnType<typeof readPreferences>>["locale"] }) {
  return <PopularDestinations locale={locale} variant="footer" limit={24} />;
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  // The homepage LCP is the hero photo. A preloaded body font competes with it on slow mobile.
  preload: false,
});

const inter = Inter({
  variable: "--font-brand",
  subsets: ["latin"],
  weight: ["600"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

// Script-specific faces load on demand via unicode-range; preloading them on every page delays LCP.
const notoGeorgian = Noto_Sans_Georgian({
  variable: "--font-noto-georgian",
  subsets: ["georgian"],
  preload: false,
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-noto-arabic",
  subsets: ["arabic"],
  preload: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  const dictionary = getDictionary(locale);
  const page = getPageSeo("home", locale);
  const base = buildPageMetadata({
    title: page.title || dictionary.meta.title,
    description: page.description || dictionary.meta.description,
    path: "/",
    locale,
    keywords: page.keywords ? [...page.keywords] : [...PRIMARY_KEYWORDS],
  });

  return {
    ...base,
    applicationName: SEO_SITE_NAME,
    icons: {
      icon: [{ url: "/brand/rac-logo-192.png?v=7", type: "image/png" }],
      apple: [{ url: "/brand/rac-logo-192.png?v=7", type: "image/png" }],
      shortcut: "/brand/rac-logo-192.png?v=7",
    },
    manifest: "/site.webmanifest",
    other: {
      "og:logo": `${SITE_URL}/brand/rac-logo.png?v=7`,
    },
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { locale, currency } = await readPreferences();
  const path = (await headers()).get("x-rac-path") || "";
  const portal = isAdminPath(path) || isPartnerPath(path) || isBusinessPartnerPath(path);
  const { softTimeout } = await import("@/lib/server/soft-timeout");
  const { defaultFxRates } = await import("@/lib/server/preferences");
  const { emptyFooterContact } = await import("@/lib/catalog/footer-contact");
  // Admin and partner pages do not show this contact. A cold database must not
  // hold their first byte. Public pages wait only briefly; the shell fills the
  // rest from the last visit and /api/footer-contact.
  const [fxRates, footerContact, googleReviews, seoCoverage] = portal
    ? [
        defaultFxRates(),
        emptyFooterContact(),
        null as { placeRating: number | null; userRatingsTotal: number | null } | null,
        null as Awaited<ReturnType<typeof import("@/lib/server/seo-coverage").getSeoCoverage>> | null,
      ]
    : await Promise.all([
        softTimeout(cachedFxRates(), defaultFxRates(), 250),
        softTimeout(cachedFooterContact(), cachedFooterContact.peek() ?? emptyFooterContact(), 400),
        softTimeout(
          import("@/lib/server/homepage-google-reviews-store").then(async (m) => {
            const cfg = await m.getHomepageGoogleReviewsConfig();
            return {
              placeRating: cfg.placeRating,
              userRatingsTotal: cfg.userRatingsTotal,
            };
          }),
          { placeRating: null, userRatingsTotal: null },
          300,
        ),
        softTimeout(
          import("@/lib/server/seo-coverage").then((m) => m.getSeoCoverage()),
          null,
          400,
        ),
      ]);
  const dir = isRtl(locale) ? "rtl" : "ltr";
  const aggregateRating =
    googleReviews?.placeRating != null &&
    googleReviews.placeRating > 0 &&
    googleReviews.userRatingsTotal != null &&
    googleReviews.userRatingsTotal > 0
      ? {
          ratingValue: googleReviews.placeRating,
          reviewCount: googleReviews.userRatingsTotal,
        }
      : null;
  const areaServed = seoCoverage?.areaServed;
  const currenciesAccepted = seoCoverage?.currenciesAccepted;

  return (
    <html
      lang={locale}
      dir={dir}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} ${notoGeorgian.variable} ${notoArabic.variable} h-full antialiased`}
    >
      <head>
        <GoogleAnalytics />
      </head>
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(sessionStorage.getItem("rac-home-top")==="1"){if("scrollRestoration"in history)history.scrollRestoration="manual";var p=function(){scrollTo(0,0);document.documentElement.scrollTop=0;if(document.body)document.body.scrollTop=0};p();addEventListener("pageshow",p);addEventListener("load",function(){p();try{sessionStorage.removeItem("rac-home-top")}catch(e){}})}}catch(e){}',
          }}
        />
        <BootSplash />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'setTimeout(function(){document.documentElement.classList.add("rac-ready")},150)',
          }}
        />
        <style>{`#nl-badge-frame,iframe[title="Powered by Netlify"],script[src*=".netlify/scripts/hud"]{display:none!important}`}</style>
        <JsonLd
          data={[
            buildWebSiteJsonLd(),
            buildLocalBusinessJsonLd(
              {
                phone: footerContact.phone,
                email: footerContact.email,
                address: formatFooterAddress(footerContact.address),
              },
              aggregateRating,
              {
                ...(areaServed?.length ? { areaServed } : {}),
                ...(currenciesAccepted ? { currenciesAccepted } : {}),
              },
            ),
            buildServiceJsonLd({
              ...(areaServed?.length ? { areaServed } : {}),
            }),
          ]}
        />
        <AppProviders locale={locale} currency={currency} fxRates={fxRates}>
          <PublicShell
            footerContact={footerContact}
            footerExtra={
              portal ? null : (
                <div className="bg-[#071536]">
                  <PopularDestinationsFooter locale={locale} />
                </div>
              )
            }
          >
            {children}
          </PublicShell>
        </AppProviders>
        <Suspense fallback={null}>
          <RouteLoadingIndicator />
        </Suspense>
        <PressFeedback />
      </body>
    </html>
  );
}
