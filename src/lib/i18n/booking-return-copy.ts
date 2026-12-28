import { isLocale, type Locale } from "@/lib/i18n/config";

type BookingReturnCopy = { home: string; tours: string; stay: string; toursLink: string };

const COPY: Record<Locale, BookingReturnCopy> = {
  en: { home: "Returning to the home page in {n}s", tours: "Returning to tours in {n}s", stay: "Stay here", toursLink: "Back to tours" },
  ka: { home: "მთავარ გვერდზე დაბრუნება {n} წამში", tours: "ტურების გვერდზე დაბრუნება {n} წამში", stay: "აქ დარჩენა", toursLink: "ტურებზე დაბრუნება" },
  de: { home: "Zurück zur Startseite in {n} s", tours: "Zurück zu den Touren in {n} s", stay: "Hier bleiben", toursLink: "Zurück zu den Touren" },
  es: { home: "Volviendo al inicio en {n} s", tours: "Volviendo a los tours en {n} s", stay: "Quedarme aquí", toursLink: "Volver a los tours" },
  fr: { home: "Retour à l’accueil dans {n} s", tours: "Retour aux circuits dans {n} s", stay: "Rester ici", toursLink: "Retour aux circuits" },
  it: { home: "Ritorno alla home tra {n} s", tours: "Ritorno ai tour tra {n} s", stay: "Resta qui", toursLink: "Torna ai tour" },
  nl: { home: "Terug naar de startpagina over {n} s", tours: "Terug naar tours over {n} s", stay: "Hier blijven", toursLink: "Terug naar tours" },
  pl: { home: "Powrót na stronę główną za {n} s", tours: "Powrót do wycieczek za {n} s", stay: "Zostań tutaj", toursLink: "Wróć do wycieczek" },
  tr: { home: "{n} sn içinde ana sayfaya dönülüyor", tours: "{n} sn içinde turlara dönülüyor", stay: "Burada kal", toursLink: "Turlara dön" },
  ru: { home: "Возврат на главную через {n} с", tours: "Возврат к турам через {n} с", stay: "Остаться здесь", toursLink: "Вернуться к турам" },
  ar: { home: "العودة إلى الصفحة الرئيسية خلال {n} ث", tours: "العودة إلى الجولات خلال {n} ث", stay: "البقاء هنا", toursLink: "العودة إلى الجولات" },
  zh: { home: "{n} 秒后返回首页", tours: "{n} 秒后返回旅游页面", stay: "留在此页", toursLink: "返回旅游页面" },
  ko: { home: "{n}초 후 홈으로 돌아갑니다", tours: "{n}초 후 투어 페이지로 돌아갑니다", stay: "여기에 머무르기", toursLink: "투어로 돌아가기" },
  th: { home: "กลับสู่หน้าแรกใน {n} วินาที", tours: "กลับสู่หน้าทัวร์ใน {n} วินาที", stay: "อยู่ที่นี่", toursLink: "กลับไปที่ทัวร์" },
};

export function bookingReturnCopy(locale: string): BookingReturnCopy {
  return isLocale(locale) ? COPY[locale] : COPY.en;
}
