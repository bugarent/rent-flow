import { deliveryCopyFor, type DeliveryCopy } from "@/components/partner/delivery/delivery-copy";

/** Tour cabinet labels for the shared delivery panel. Fleet copy stays in delivery-copy.ts. */
export function tourTransferCopyFor(locale: string): DeliveryCopy {
  const base = deliveryCopyFor(locale);
  if (locale === "ka") {
    return {
      ...base,
      title: "ტრანსფერი",
      oneWay: "დაწყების ფასი",
      help: "თქვენი ოპერირების ქვეყნები პირადი ინფოდან მოდის. ქვეყნის დამატებისას ჩანს ამ ქვეყნის აეროპორტები და დიდი ქალაქები, საიდანაც ტურისტები იწყებენ ტურს. აირჩიეთ ადგილები და მიუთითეთ დაწყების ფასი (0 = უფასო).",
      errLoad: "ტრანსფერის ფასები ვერ ჩაიტვირთა. განაახლეთ გვერდი.",
      noneAdded: "ამ ქვეყანაში ჯერ არცერთი დაწყების ადგილი არ არის არჩეული. ქვემოთ აირჩიეთ აეროპორტი ან ქალაქი.",
      pickerTitle: "აირჩიეთ აეროპორტი ან დიდი ქალაქი",
      offHint: "გამორთვისას ადგილი სიიდან გაქრება, ფასები კი შეინახება — ისევ შეგიძლიათ აირჩიოთ.",
    };
  }
  if (locale === "ru") {
    return {
      ...base,
      title: "Трансфер",
      oneWay: "Цена старта",
      help: "Страны операций берутся из личной информации. После добавления страны видны её аэропорты и крупные города, откуда туристы обычно начинают тур. Выберите места и укажите цену старта (0 = бесплатно).",
      errLoad: "Не удалось загрузить цены трансфера. Обновите страницу.",
      noneAdded: "В этой стране ещё не выбрано место старта. Ниже выберите аэропорт или город.",
      pickerTitle: "Выберите аэропорт или крупный город",
      offHint: "При выключении место уходит из списка, цены сохраняются — его можно выбрать снова.",
    };
  }
  return {
    ...base,
    title: "Transfer",
    oneWay: "Start price",
    help: "Your operating countries come from Personal info. After you add a country, its airports and major cities appear — the places tourists usually start a tour. Select those places and set a start price (0 = free).",
    errLoad: "Transfer prices could not be loaded. Please refresh the page.",
    noneAdded: "No start place is selected for this country yet. Choose an airport or city below.",
    pickerTitle: "Choose an airport or major city",
    offHint: "Switching a place off removes it from the list; its prices are kept and it can be selected again.",
  };
}

export function tourStartFromPlaceText(locale: string) {
  if (locale === "ka") return "ტურის დაწყება შერჩეული ადგილიდან";
  if (locale === "ru") return "Тур начинается в выбранном месте";
  return "The tour starts from the selected place";
}
