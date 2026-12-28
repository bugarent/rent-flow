import type { Locale } from "@/lib/i18n/config";

export type PartnerCabinetSwitchCopy = {
  label: string;
  fleet: string;
  tours: string;
  /** Short mobile label for the other-country fleet selector. */
  countries: string;
};

export const partnerCabinetSwitchCopy: Record<Locale, PartnerCabinetSwitchCopy> = {
  en: { label: "Cabinet", fleet: "Fleet", tours: "Tours", countries: "Countries" },
  ka: { label: "კაბინეტი", fleet: "ავტოპარკი", tours: "ტურები", countries: "ქვეყნები" },
  de: { label: "Konto", fleet: "Flotte", tours: "Touren", countries: "Länder" },
  es: { label: "Panel", fleet: "Flota", tours: "Tours", countries: "Países" },
  fr: { label: "Espace", fleet: "Flotte", tours: "Circuits", countries: "Pays" },
  it: { label: "Area", fleet: "Flotta", tours: "Tour", countries: "Paesi" },
  nl: { label: "Omgeving", fleet: "Vloot", tours: "Tours", countries: "Landen" },
  pl: { label: "Panel", fleet: "Flota", tours: "Wycieczki", countries: "Kraje" },
  tr: { label: "Panel", fleet: "Filo", tours: "Turlar", countries: "Ülkeler" },
  ru: { label: "Кабинет", fleet: "Автопарк", tours: "Туры", countries: "Страны" },
  ar: { label: "لوحة التحكم", fleet: "الأسطول", tours: "الجولات", countries: "الدول" },
  zh: { label: "工作台", fleet: "车队", tours: "旅游", countries: "国家" },
  ko: { label: "대시보드", fleet: "차량", tours: "투어", countries: "국가" },
  th: { label: "แดชบอร์ด", fleet: "กองรถ", tours: "ทัวร์", countries: "ประเทศ" },
};
