import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { tourUi } from "@/lib/tours/tour-ui";

/** Translate the starter examples on a new tour form. Saved tours keep the partner's own text. */
export function localizeEmptyTour(tour: DedicatedTour, locale: string): DedicatedTour {
  const t = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  return {
    ...tour,
    includedItems: tour.includedItems.map((item) =>
      item === "Local guide" ? t("Local guide", "ადგილობრივი გიდი", "Местный гид") : item,
    ),
    notIncludedItems: tour.notIncludedItems.map((item) =>
      item === "Personal shopping and souvenirs"
        ? t("Personal shopping and souvenirs", "პირადი შოპინგი და სუვენირები", "Личные покупки и сувениры")
        : item,
    ),
    itinerary: tour.itinerary.map((item) => {
      if (item === "Colosseum") return t("Colosseum", "კოლოსეუმი", "Колизей");
      if (item === "Return to the meeting point in Rome") {
        return t("Return to the meeting point in Rome", "დაბრუნება რომის შეხვედრის ადგილზე", "Возврат к месту встречи в Риме");
      }
      return item;
    }),
    startPoint:
      tour.startPoint === "Hotel pickup or the central meeting point in Rome"
        ? t(
            "Hotel pickup or the central meeting point in Rome",
            "სასტუმროდან აყვანა ან ცენტრალური შეხვედრის ადგილი რომში",
            "Трансфер из отеля или центральное место встречи в Риме",
          )
        : tour.startPoint,
    endPoint:
      tour.endPoint === "Drop-off at the meeting point in Rome"
        ? t("Drop-off at the meeting point in Rome", "ჩამოსვლა რომის შეხვედრის ადგილზე", "Высадка у места встречи в Риме")
        : tour.endPoint,
    tickets: tour.tickets.map((ticket) =>
      ticket.title === "Adult" ? { ...ticket, title: t("Adult", "ზრდასრული", "Взрослый") } : ticket,
    ),
  };
}
