import { isLocale, type Locale } from "@/lib/i18n/config";
import { regionName } from "@/lib/i18n/place-label";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { TOUR_UI_EXTRA } from "@/lib/tours/tour-ui-extra";

export { uiLocaleTag } from "@/lib/i18n/ui-text";

export type ExtraTourLocale = Exclude<Locale, "en" | "ka" | "ru">;

/** Tour UI copy: ka/ru from the call site, every other site language from the tour packs. */
export function tourUi(
  locale: string | null | undefined,
  en: string,
  ka: string,
  ru: string,
): string {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  if (!locale || locale === "en" || !isLocale(locale)) return en;
  const extra = TOUR_UI_EXTRA[locale as ExtraTourLocale];
  return extra?.[en] || en;
}

export function tourFill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}

export function tourPeopleNote(locale: string, people: number): string {
  if (locale === "de") return people === 1 ? "1 Person" : `${people} Personen`;
  if (locale === "fr") return people === 1 ? "1 personne" : `${people} personnes`;
  if (locale === "es") return people === 1 ? "1 persona" : `${people} personas`;
  if (locale === "it") return people === 1 ? "1 persona" : `${people} persone`;
  if (locale === "nl") return people === 1 ? "1 persoon" : `${people} personen`;
  if (locale === "pl") return people === 1 ? "1 osoba" : `${people} osoby`;
  return tourFill(tourUi(locale, "{n} people", "{n} ადამიანი", "{n} человек"), { n: people });
}

export function tourMinPeopleNote(locale: string, people: number): string {
  if (people === 1) {
    if (locale === "de") return "Für diese Tour ist mindestens 1 Person nötig.";
    if (locale === "fr") return "Ce circuit nécessite au moins 1 personne.";
    if (locale === "es") return "Este tour necesita al menos 1 persona.";
    if (locale === "it") return "Questo tour richiede almeno 1 persona.";
    if (locale === "nl") return "Deze tour heeft minstens 1 persoon nodig.";
    if (locale === "pl") return "Ta wycieczka wymaga co najmniej 1 osoby.";
  }
  return tourFill(
    tourUi(
      locale,
      "This tour needs at least {n} people.",
      "ამ ტურისთვის აუცილებელია მინიმუმ {n} ადამიანი.",
      "Для этого тура нужно минимум {n} человек.",
    ),
    { n: people },
  );
}

/** Country name in the tour UI language. */
export function tourCountryName(locale: string, iso2: string, fallback = ""): string {
  return regionName(locale, iso2, fallback || worldCountryName(iso2) || iso2);
}

const AUTO_PEOPLE_NOTE =
  /^\d+\s+(people|person|ადამიანი|человек|человека|Personen|Person|personas|persona|personnes|personne|persone|personen|osoby|osób|kişi|أشخاص|شخص|人|명|คน)$/i;

export function isAutoTourPeopleNote(note: string): boolean {
  return AUTO_PEOPLE_NOTE.test(note.trim());
}
