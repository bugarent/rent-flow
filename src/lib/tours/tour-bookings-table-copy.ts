import type { BookingsTableCopy } from "@/components/bookings/bookings-table-copy";
import { tourUi } from "@/lib/tours/tour-ui";

/** Column and toolbar labels for tour booking lists. Fleet tables keep bookings-table-copy. */
export function tourBookingsTableCopy(locale: string): Partial<BookingsTableCopy> {
  const t = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  return {
    title: t("Bookings", "ჯავშნები", "Бронирования"),
    search: t("Search", "ძებნა…", "Поиск…"),
    filters: t("Filters", "ფილტრები", "Фильтры"),
    all: t("All", "ყველა", "Все"),
    paid: t("Active", "აქტიური", "Активные"),
    current: t("In progress", "მიმდინარე", "В процессе"),
    completed: t("Completed", "დასრულებული", "Завершённые"),
    cancelled: t("Cancelled", "გაუქმებული", "Отменённые"),
    empty: t("Partner cancelled", "პარტნიორმა გააუქმა", "Отменено партнёром"),
    colCar: t("Tour", "ტური", "Тур"),
    colDriver: t("Guest", "სტუმარი", "Гость"),
    colFrom: t("From", "დან", "С"),
    colTo: t("To", "მდე", "До"),
    colPrice: t("Price", "ფასი", "Цена"),
    colTotal: t("Total price", "ჯამური ფასი", "Итоговая цена"),
    colStatus: t("Status", "სტატუსი", "Статус"),
    noRows: t("No bookings found.", "ჯავშნები ვერ მოიძებნა.", "Бронирования не найдены."),
    view: t("View", "ნახვა", "Смотреть"),
  };
}
