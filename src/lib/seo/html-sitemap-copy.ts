import type { Locale } from "@/lib/i18n/config";

export type HtmlSitemapCopy = {
  footer: string;
  title: string;
  lead: string;
  airports: string;
  cities: string;
  cars: string;
  otherCars: string;
};

const COPY: Record<Locale, HtmlSitemapCopy> = {
  en: {
    footer: "Site map",
    title: "Site map",
    lead: "Airports, cities and cars listed on Rent Airport Cars.",
    airports: "Airports",
    cities: "Cities",
    cars: "Cars",
    otherCars: "Other cars",
  },
  ka: {
    footer: "საიტის რუკა",
    title: "საიტის რუკა",
    lead: "აეროპორტები, ქალაქები და მანქანები Rent Airport Cars-ზე.",
    airports: "აეროპორტები",
    cities: "ქალაქები",
    cars: "მანქანები",
    otherCars: "სხვა მანქანები",
  },
  ru: {
    footer: "Карта сайта",
    title: "Карта сайта",
    lead: "Аэропорты, города и автомобили на Rent Airport Cars.",
    airports: "Аэропорты",
    cities: "Города",
    cars: "Автомобили",
    otherCars: "Другие автомобили",
  },
  de: {
    footer: "Sitemap",
    title: "Sitemap",
    lead: "Flughäfen, Städte und Autos auf Rent Airport Cars.",
    airports: "Flughäfen",
    cities: "Städte",
    cars: "Autos",
    otherCars: "Weitere Autos",
  },
  fr: {
    footer: "Plan du site",
    title: "Plan du site",
    lead: "Aéroports, villes et voitures sur Rent Airport Cars.",
    airports: "Aéroports",
    cities: "Villes",
    cars: "Voitures",
    otherCars: "Autres voitures",
  },
  es: {
    footer: "Mapa del sitio",
    title: "Mapa del sitio",
    lead: "Aeropuertos, ciudades y coches en Rent Airport Cars.",
    airports: "Aeropuertos",
    cities: "Ciudades",
    cars: "Coches",
    otherCars: "Otros coches",
  },
  it: {
    footer: "Mappa del sito",
    title: "Mappa del sito",
    lead: "Aeroporti, città e auto su Rent Airport Cars.",
    airports: "Aeroporti",
    cities: "Città",
    cars: "Auto",
    otherCars: "Altre auto",
  },
  nl: {
    footer: "Sitemap",
    title: "Sitemap",
    lead: "Luchthavens, steden en auto's op Rent Airport Cars.",
    airports: "Luchthavens",
    cities: "Steden",
    cars: "Auto's",
    otherCars: "Overige auto's",
  },
  pl: {
    footer: "Mapa strony",
    title: "Mapa strony",
    lead: "Lotniska, miasta i samochody na Rent Airport Cars.",
    airports: "Lotniska",
    cities: "Miasta",
    cars: "Samochody",
    otherCars: "Inne samochody",
  },
  tr: {
    footer: "Site haritası",
    title: "Site haritası",
    lead: "Rent Airport Cars üzerindeki havalimanları, şehirler ve araçlar.",
    airports: "Havalimanları",
    cities: "Şehirler",
    cars: "Araçlar",
    otherCars: "Diğer araçlar",
  },
  ar: {
    footer: "خريطة الموقع",
    title: "خريطة الموقع",
    lead: "المطارات والمدن والسيارات على Rent Airport Cars.",
    airports: "المطارات",
    cities: "المدن",
    cars: "السيارات",
    otherCars: "سيارات أخرى",
  },
  zh: {
    footer: "网站地图",
    title: "网站地图",
    lead: "Rent Airport Cars 上的机场、城市和车辆。",
    airports: "机场",
    cities: "城市",
    cars: "车辆",
    otherCars: "其他车辆",
  },
  ko: {
    footer: "사이트맵",
    title: "사이트맵",
    lead: "Rent Airport Cars의 공항, 도시, 차량.",
    airports: "공항",
    cities: "도시",
    cars: "차량",
    otherCars: "기타 차량",
  },
  th: {
    footer: "แผนผังเว็บไซต์",
    title: "แผนผังเว็บไซต์",
    lead: "สนามบิน เมือง และรถบน Rent Airport Cars",
    airports: "สนามบิน",
    cities: "เมือง",
    cars: "รถ",
    otherCars: "รถอื่น ๆ",
  },
};

export function htmlSitemapCopy(locale: string): HtmlSitemapCopy {
  return COPY[locale as Locale] || COPY.en;
}
