import { uiText } from "@/lib/i18n/ui-text";

export type TourThemeShot = {
  webp: string;
  avif: string;
  width: number;
  height: number;
  alt: (locale: string) => string;
};

/** Ten local tour visuals: hiking, canyons, caves, water, coast, and cultural day trips. */
export const TOUR_THEME_SHOTS: TourThemeShot[] = [
  {
    webp: "/images/tours/tour-hike.webp",
    avif: "/images/tours/tour-hike.avif",
    width: 960,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Hiking trail through a mountain valley", "სამთო ბილიკი ხეობისკენ", "Тропа в горной долине"),
  },
  {
    webp: "/images/tours/tour-jeep.webp",
    avif: "/images/tours/tour-jeep.avif",
    width: 960,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Jeep tour along a canyon road", "ჯიპ-ტური კანიონის გზაზე", "Джип-тур по дороге каньона"),
  },
  {
    webp: "/images/tours/tour-cave.webp",
    avif: "/images/tours/tour-cave.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(
        locale,
        "Lit walkway inside a limestone cave",
        "განათებული ბილიკი კირქვის მღვიმეში",
        "Освещённая дорожка в известняковой пещере",
      ),
  },
  {
    webp: "/images/tours/tour-active.webp",
    avif: "/images/tours/tour-active.avif",
    width: 960,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Kayak on a clear mountain lake", "კაიაკი მთის გამჭვირვალე ტბაზე", "Каяк на прозрачном горном озере"),
  },
  {
    webp: "/images/tours/tour-relax.webp",
    avif: "/images/tours/tour-relax.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Coastal terrace looking over the sea", "სანაპირო ტერასა ზღვის ხედით", "Терраса на берегу моря"),
  },
  {
    webp: "/images/countries/ge.webp",
    avif: "/images/countries/ge.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(
        locale,
        "Mountain church and village on a day trip",
        "მთის ეკლესია და სოფელი ერთდღიან გასვლაზე",
        "Горная церковь и село на однодневной поездке",
      ),
  },
  {
    webp: "/images/countries/am.webp",
    avif: "/images/countries/am.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Stone cascade and city viewpoint", "ქვის კასკადი და ქალაქის ხედი", "Каменный каскад и вид на город"),
  },
  {
    webp: "/images/countries/me.webp",
    avif: "/images/countries/me.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(
        locale,
        "Old town on a bay below the mountains",
        "ძველი ქალაქი ყურეში, მთების ქვეშ",
        "Старый город в бухте у подножия гор",
      ),
  },
  {
    webp: "/images/countries/hr.webp",
    avif: "/images/countries/hr.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(locale, "Walled old town by the sea", "გალავნიანი ძველი ქალაქი ზღვის პირას", "Старый город у моря за крепостной стеной"),
  },
  {
    webp: "/images/countries/al.webp",
    avif: "/images/countries/al.avif",
    width: 1280,
    height: 720,
    alt: (locale) =>
      uiText(
        locale,
        "Hillside village and fortress above a river",
        "სოფელი და ციხე მდინარის თავზე",
        "Село и крепость над рекой",
      ),
  },
];
