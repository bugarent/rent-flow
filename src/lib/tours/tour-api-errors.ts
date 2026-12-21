import { isLocale } from "@/lib/i18n/config";
import { TOUR_ERRORS_KA, TOUR_ERRORS_RU, TOUR_UI_ERRORS } from "@/lib/tours/tour-ui-errors-data";

function closing(locale: string): string {
  if (locale === "zh") return "。";
  if (locale === "th") return "";
  return ".";
}

/**
 * Show a tour API message in the page language. Unknown server messages stay as they are,
 * so nothing is hidden; an empty message uses the translated fallback.
 */
export function tourApiError(locale: string | null | undefined, message: unknown, fallback: string): string {
  const raw = typeof message === "string" ? message.trim() : "";
  if (!raw) return fallback;
  if (!locale || locale === "en" || !isLocale(locale)) return raw;
  const key = raw.replace(/[.。]+$/, "");
  const hadPeriod = key !== raw;
  let text: string | undefined;
  if (locale === "ka") text = TOUR_ERRORS_KA[key];
  else if (locale === "ru") text = TOUR_ERRORS_RU[key];
  else text = TOUR_UI_ERRORS[locale as keyof typeof TOUR_UI_ERRORS]?.[key];
  if (!text) return raw;
  return hadPeriod ? `${text}${closing(locale)}` : text;
}
