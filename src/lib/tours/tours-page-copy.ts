import { uiText } from "@/lib/i18n/ui-text";

export function toursHeroTitle(locale: string) {
  return uiText(
    locale,
    "Tours, Excursions and Activities",
    "ტურები, ექსკურსიები და აქტივობები",
    "Туры, экскурсии и активности",
  );
}

/** Alt text for the hero photo: the scene, plus the page topic. */
export function toursHeroImageAlt(locale: string) {
  return uiText(
    locale,
    "Mountain hiking trail above a green valley — tours, excursions and activities",
    "მთის სალაშქრო ბილიკი მწვანე ხეობაზე — ტურები, ექსკურსიები და აქტივობები",
    "Горная тропа над зелёной долиной — туры, экскурсии и активности",
  );
}

export function toursHeroSubtitle(locale: string) {
  return uiText(
    locale,
    "Book the best routes online",
    "დაჯავშნეთ საუკეთესო მარშრუტები ონლაინ",
    "Бронируйте лучшие маршруты онлайн",
  );
}

/** Search-result title: the visible heading and line under it, as one sentence. */
export function toursPageTitle(locale: string) {
  return uiText(
    locale,
    "Tours, Excursions and Activities — Book the Best Routes Online",
    "ტურები, ექსკურსიები და აქტივობები — დაჯავშნეთ საუკეთესო მარშრუტები ონლაინ",
    "Туры, экскурсии и активности — бронируйте лучшие маршруты онлайн",
  );
}

export function toursPageDescription(locale: string) {
  return uiText(
    locale,
    "Book guided tours, excursions and activities in Kutaisi, Tbilisi, Batumi and cities worldwide. Compare routes and choose your date online.",
    "დაჯავშნეთ გიდიანი ტურები, ექსკურსიები და აქტივობები ქუთაისში, თბილისში, ბათუმსა და მსოფლიოს ქალაქებში. შეადარეთ მარშრუტები და აირჩიეთ თარიღი ონლაინ.",
    "Бронируйте экскурсии и активности в Кутаиси, Тбилиси, Батуми и городах мира. Сравните маршруты и выберите дату онлайн.",
  );
}

export function toursCatalogHeading(locale: string) {
  return uiText(
    locale,
    "Popular destinations and tours",
    "პოპულარული მიმართულებები და ტურები",
    "Популярные направления и туры",
  );
}

/** Unique H1 / title for `/tours/place/[code]` destination pages. */
export function tourPlaceHeading(locale: string, city: string) {
  const place = city.trim() || "this destination";
  return uiText(
    locale,
    `Tours and excursions in ${place}`,
    `ტურები და ექსკურსიები — ${place}`,
    `Туры и экскурсии в городе ${place}`,
  );
}

export function tourPlaceDescription(locale: string, city: string, country?: string) {
  const place = city.trim() || "this destination";
  const where = country?.trim() ? `${place}, ${country.trim()}` : place;
  return uiText(
    locale,
    `Browse guided tours, day trips and activities in ${where}. Compare routes and book your date online.`,
    `ნახეთ გიდიანი ტურები, ერთდღიანი გასვლები და აქტივობები — ${where}. შეადარეთ მარშრუტები და დაჯავშნეთ თარიღი ონლაინ.`,
    `Смотрите экскурсии, однодневные поездки и активности в ${where}. Сравните маршруты и забронируйте дату онлайн.`,
  );
}
