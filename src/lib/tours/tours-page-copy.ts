import { uiText } from "@/lib/i18n/ui-text";

export function toursHeroTitle(locale: string) {
  return uiText(
    locale,
    "Tours, Day Trips & Activities – Book Top Local Experiences",
    "ტურები, ექსკურსიები და აქტივობები – დაჯავშნეთ საუკეთესო მარშრუტები ონლაინ",
    "Туры, экскурсии и активности — бронируйте лучшие маршруты онлайн",
  );
}

export function toursHeroSubtitle(locale: string) {
  return uiText(
    locale,
    "Choose a destination and a date, or browse popular tours and local activities.",
    "აირჩიეთ მიმართულება და თარიღი, ან გაეცანით პოპულარულ ტურებსა და ადგილობრივ აქტივობებს.",
    "Выберите направление и дату или посмотрите популярные туры и местные активности.",
  );
}

export function toursCatalogHeading(locale: string) {
  return uiText(
    locale,
    "Popular destinations and tours — day trips, nature and activities",
    "პოპულარული მიმართულებები და ტურები – ერთდღიანი გასვლები, ბუნება და აქტივობები",
    "Популярные направления и туры — однодневные поездки, природа и активности",
  );
}
