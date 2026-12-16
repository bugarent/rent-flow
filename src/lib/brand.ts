/** Display brand name everywhere (footer, invoices, UI) — never the bare domain. */
export const SITE_NAME = "Rent Airport Cars";
export const SITE_DOMAIN = "rentairportcars.com";
/** Brand name search engines show above the URL (WebSite name, og:site_name, Google sitename). */
export const SEO_SITE_NAME = "Rent Airport Cars";

/** Public support email — used by contact modal / mailto when footer config is unavailable. */
export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "info@rentairportcars.com";

export const HERO_BACKGROUND_URL = "/images/hero-tarmac.webp?v=6";
export const MANAGE_BOOKING_BACKDROP_URL = "/images/manage-booking-backdrop.webp?v=2";
/** Partner “Create auto” page — airport + rental cars, brand-associated. */
export const CREATE_AUTO_BACKDROP_URL = "/images/create-auto-backdrop.webp?v=3";

export const DEFAULT_GOOGLE_MAPS_URL =
  "https://maps.google.com/?q=Kutaisi+International+Airport";

/** Admin WhatsApp for custom bookings / lead generation. Override with NEXT_PUBLIC_WHATSAPP_NUMBER (digits only, country code). */
export const WHATSAPP_NUMBER = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER ?? "995555000000";

export const WHATSAPP_CUSTOM_BOOKING_TEXT =
  "Hello! I need a custom car & driver booking on rentairportcars.com";

export const WHATSAPP_SUPPORT_TEXT =
  "Hello! I need support with an airport car rental on rentairportcars.com";

export function whatsappUrl(message: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export const BOOKING_BUFFER_HOURS = 12;
/** Fleet/car listings — original gallery (1+ required, up to 8). */
export const FLEET_MIN_PUBLIC_PHOTOS = 1;
export const FLEET_MAX_PUBLIC_PHOTOS = 8;
/** Tour listings — same gallery bounds; cover badge stays tour-only in the form. */
export const TOUR_MIN_PUBLIC_PHOTOS = 1;
export const TOUR_MAX_PUBLIC_PHOTOS = 8;

/** Default = fleet (keeps car APIs/UI on the original rules). */
export const MIN_PUBLIC_PHOTOS = FLEET_MIN_PUBLIC_PHOTOS;
/** Upper bound used when clamping search/display photos. */
export const MAX_PUBLIC_PHOTOS = TOUR_MAX_PUBLIC_PHOTOS;

export function photoLimitsForListing(kind: "fleet" | "tour" | "hotel" = "fleet"): {
  min: number;
  max: number;
} {
  if (kind === "tour") {
    return { min: TOUR_MIN_PUBLIC_PHOTOS, max: TOUR_MAX_PUBLIC_PHOTOS };
  }
  return { min: FLEET_MIN_PUBLIC_PHOTOS, max: FLEET_MAX_PUBLIC_PHOTOS };
}

export function clampPublicPhotoUrls(urls: unknown, max = MAX_PUBLIC_PHOTOS): string[] {
  if (!Array.isArray(urls)) return [];
  const out: string[] = [];
  for (const raw of urls) {
    const url = String(raw ?? "").trim();
    if (!url || url === "undefined" || url === "null") continue;
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
}
export const OTP_LENGTH = 6;
export const OTP_TTL_MINUTES = 10;
export const DEPOSIT_MIN_PERCENT = 0;
export const DEPOSIT_MAX_PERCENT = 20;
