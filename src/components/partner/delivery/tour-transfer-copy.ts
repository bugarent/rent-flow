import { deliveryCopyFor, type DeliveryCopy } from "@/components/partner/delivery/delivery-copy";
import { tourUi } from "@/lib/tours/tour-ui";

/** Tour cabinet labels for the shared delivery panel. Fleet copy stays in delivery-copy.ts. */
export function tourTransferCopyFor(locale: string): DeliveryCopy {
  const base = deliveryCopyFor(locale);
  const t = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  return {
    ...base,
    title: t("Transfer", "ტრანსფერი", "Трансфер"),
    city: t("City", "ქალაქი", "Город"),
    place: t("Place", "ადგილი", "Место"),
    oneWay: t("Start price", "დაწყების ფასი", "Цена старта"),
    hours: t("h", "სთ", "ч"),
    days: t("days", "დღე", "дн."),
    minutes: t("min", "წთ", "мин"),
    save: t("Save", "შენახვა", "Сохранить"),
    saving: t("Saving…", "ინახება…", "Сохранение…"),
    saved: t("Saved", "შენახულია", "Сохранено"),
    emptyCountries: t(
      "No operating country is selected in Personal info yet.",
      "პირად ინფოში ჯერ არც ერთი ოპერირების ქვეყანა არ გაქვთ არჩეული.",
      "В личной информации ещё не выбрана страна операций.",
    ),
    openPersonal: t("Personal info", "პირადი ინფო", "Личная информация"),
    help: "",
    free: t("Free", "უფასო", "Бесплатно"),
    maxHint: t("max {amount}", "მაქს. {amount}", "макс. {amount}"),
    priceCapped: t(
      "Admin limit is {amount}. The price was lowered to the limit.",
      "ადმინის ლიმიტია {amount}. ფასი ჩამოიწია ლიმიტამდე.",
      "Лимит администратора {amount}. Цена снижена до лимита.",
    ),
    errSave: t(
      "Could not save. Your saved prices were not changed — please try again.",
      "შენახვა ვერ მოხერხდა. შენახული ფასები არ შეცვლილა — სცადეთ ხელახლა.",
      "Не удалось сохранить. Сохранённые цены не изменились — попробуйте ещё раз.",
    ),
    errLoad: t(
      "Transfer prices could not be loaded. Please refresh the page.",
      "ტრანსფერის ფასები ვერ ჩაიტვირთა. განაახლეთ გვერდი.",
      "Не удалось загрузить цены трансфера. Обновите страницу.",
    ),
    loading: t("Loading", "იტვირთება…", "Загрузка…"),
    statusOn: t("On", "ჩართული", "Вкл."),
    statusOff: t("Off", "გამორთული", "Выкл."),
    toggling: t("Saving…", "ინახება…", "Сохранение…"),
    addPlaces: t("Add place", "ადგილის დამატება", "Добавить место"),
    pickerTitle: t("Choose an airport or major city", "აირჩიეთ აეროპორტი ან დიდი ქალაქი", "Выберите аэропорт или крупный город"),
    airports: t("Airports", "აეროპორტები", "Аэропорты"),
    cities: t("Cities", "ქალაქები", "Города"),
    addSelected: t("Add ({n})", "დამატება ({n})", "Добавить ({n})"),
    adding: t("Adding…", "ემატება…", "Добавление…"),
    cancel: t("Cancel", "გაუქმება", "Отмена"),
    noneAdded: t(
      "No start place is selected for this country yet. Choose an airport or city below.",
      "ამ ქვეყანაში ჯერ არცერთი დაწყების ადგილი არ არის არჩეული. ქვემოთ აირჩიეთ აეროპორტი ან ქალაქი.",
      "В этой стране ещё не выбрано место старта. Ниже выберите аэропорт или город.",
    ),
    allAdded: t(
      "All places in this country are already added.",
      "ამ ქვეყნის ყველა ადგილი უკვე დამატებულია.",
      "Все места этой страны уже добавлены.",
    ),
    noOptions: t(
      "No places are in the catalog for this country yet.",
      "ამ ქვეყნისთვის ადგილები ჯერ არ არის კატალოგში.",
      "Для этой страны в каталоге пока нет мест.",
    ),
    placesCount: t("{n} places", "{n} ადგილი", "{n} мест"),
    offHint: t(
      "Switching a place off removes it from the list; its prices are kept and it can be selected again.",
      "გამორთვისას ადგილი სიიდან გაქრება, ფასები კი შეინახება — ისევ შეგიძლიათ აირჩიოთ.",
      "При выключении место уходит из списка, цены сохраняются — его можно выбрать снова.",
    ),
    collapseCountry: t("Collapse country", "ქვეყნის აკეცვა", "Свернуть страну"),
    expandCountry: t("Expand country", "ქვეყნის გაშლა", "Развернуть страну"),
  };
}

export function tourStartFromPlaceText(locale: string) {
  return tourUi(
    locale,
    "The tour starts from the selected place",
    "ტურის დაწყება შერჩეული ადგილიდან",
    "Тур начинается в выбранном месте",
  );
}
