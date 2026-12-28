"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CountryFlag } from "@/components/ui/country-flag";
import { ResidenceCountrySelect } from "@/components/cars/residence-country-select";
import { PhoneMessengerIcons } from "@/components/partner/phone-messenger-icons";
import { DialCodeSelect } from "@/components/partner/phone-country-field";
import { useSurfaceDictionary } from "@/components/providers/use-surface-dictionary";
import { dialCodeForIso2, nationalDigits } from "@/lib/catalog/dial-codes";
import { WORLD_COUNTRIES, worldCountryName } from "@/lib/catalog/world-countries";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/lib/i18n/config";
import { tourCountryName, tourUi } from "@/lib/tours/tour-ui";
import { PARTNER_SOCIAL_PLATFORMS, type PartnerSocialPlatform } from "@/lib/partner";
import { cn } from "@/lib/utils";

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      title: "მომხმარებლის კლონირება",
      close: "დახურვა",
      help: "შეავსეთ განაცხადი იმ ქვეყნისთვის, სადაც ცალკე ავტოპარკი გაქვთ. მოდერაციის შემდეგ ქვეყნის ტაბი გამოჩნდება პირადი ინფოს ზოლში.",
      firstName: "სახელი",
      lastName: "გვარი",
      country: "ქვეყანა",
      address: "ცენტრალური ოფისის მისამართი",
      languages: "კლიენტთან კომუნიკაციისთვის ხელმისაწვდომი ენები",
      countries: "ოპერირების ქვეყანა",
      selectCountry: "აირჩიეთ ქვეყანა",
      add: "დამატება",
      remove: "წაშლა",
      countriesHelp: "აირჩიეთ ერთი ქვეყანა, სადაც ამ კაბინეტის ავტოპარკი იმუშავებს.",
      noCountries: "ოპერირების ქვეყანა არ არის მითითებული",
      primaryPhone: "ძირითადი მობილური ტელეფონის ნომერი",
      managerPhone: "მეორე ტელეფონი",
      phoneCodeRequired: "ქვეყნის კოდი აუცილებელია. აირჩიეთ სიიდან და ნომერში მხოლოდ ციფრები ჩაწერეთ.",
      website: "ვებსაიტი",
      noWebsite: "არ მაქვს ვებსაიტი",
      submit: "განაცხადის გაგზავნა მოდერაციაზე",
      submitting: "იგზავნება…",
      received: "განაცხადი გაიგზავნა მოდერაციაზე",
      receivedBody: "ადმინის დამტკიცების შემდეგ ამ ქვეყნის კაბინეტი გამოჩნდება პირადი ინფოს ზოლში.",
      done: "დახურვა",
    };
  }
  if (locale === "ru") {
    return {
      title: "Клонирование кабинета",
      close: "Закрыть",
      help: "Заполните заявку для страны с отдельным автопарком. После модерации вкладка страны появится в полосе личной информации.",
      firstName: "Имя",
      lastName: "Фамилия",
      country: "Страна",
      address: "Адрес центрального офиса",
      languages: "Языки общения с клиентами",
      countries: "Страна операций",
      selectCountry: "Выберите страну",
      add: "Добавить",
      remove: "Удалить",
      countriesHelp: "Выберите одну страну для автопарка этого кабинета.",
      noCountries: "Страна операций не указана",
      primaryPhone: "Основной мобильный",
      managerPhone: "Второй телефон",
      phoneCodeRequired: "Код страны обязателен. Выберите его в списке и вводите только номер.",
      website: "Сайт",
      noWebsite: "У меня нет сайта",
      submit: "Отправить на модерацию",
      submitting: "Отправка…",
      received: "Заявка отправлена на модерацию",
      receivedBody: "После одобрения админом кабинет этой страны появится в полосе личной информации.",
      done: "Закрыть",
    };
  }
  return {
    title: "Clone cabinet",
    close: "Close",
    help: "Apply for a country where you run a separate fleet. After moderation, a country tab appears on the personal-info bar.",
    firstName: "First name",
    lastName: "Last name",
    country: "Country",
    address: "Central office address",
    languages: "Languages available for client communication",
    countries: "Operating country",
    selectCountry: "Select country",
    add: "Add",
    remove: "Remove",
    countriesHelp: "Choose one country for this cabinet’s fleet.",
    noCountries: "No operating country set",
    primaryPhone: "Primary mobile phone",
    managerPhone: "Secondary phone",
    phoneCodeRequired: "A country code is required. Choose it in the list and enter only the number.",
    website: "Website",
    noWebsite: "I don't have a website",
    submit: "Submit for moderation",
    submitting: "Sending…",
    received: "Application sent for moderation",
    receivedBody: "After admin approval, this country’s cabinet appears on the personal-info bar.",
    done: "Close",
  };
}

function phoneOk(value: string) {
  return nationalDigits(value).length >= 8;
}

function nationalOnly(iso2: string, raw: string) {
  const digits = raw.replace(/\D/g, "");
  const dial = dialCodeForIso2(iso2);
  if (raw.trim().startsWith("+") && dial && digits.startsWith(dial)) return digits.slice(dial.length);
  return digits.replace(/^0+/, "");
}

function websiteOk(value: string) {
  const site = value.trim();
  return site.length >= 4 && !/\s/.test(site) && site.includes(".");
}

function fieldClass(invalid: boolean) {
  return cn(
    "mt-1 w-full rounded-md border bg-white px-3 py-2 text-base font-normal text-slate-900 outline-none",
    invalid ? "border-red-500 bg-red-50" : "border-[#c5ced8] focus:border-sky-500",
  );
}

export type CountryCabinetPrefill = {
  firstName?: string;
  lastName?: string;
  officeCountry?: string;
  address?: string;
  languages?: string[];
  primaryPhone?: string;
  primaryIso2?: string;
  primaryMessengers?: PartnerSocialPlatform[];
  managerPhone?: string;
  managerIso2?: string;
  managerMessengers?: PartnerSocialPlatform[];
  website?: string;
  blockedCountries?: string[];
};

/** Partnership-style application to open a separate fleet cabinet in another country. */
function tourCopyFor(locale: string) {
  const t = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  return {
    title: t("Clone cabinet", "მომხმარებლის კლონირება", "Клонирование кабинета"),
    close: t("Close", "დახურვა", "Закрыть"),
    help: t(
      "Apply for a country where you run a separate tour operation. After moderation, a country tab appears on the personal-info bar.",
      "შეავსეთ განაცხადი იმ ქვეყნისთვის, სადაც ტურებს ცალკე აწარმოებთ. მოდერაციის შემდეგ ქვეყნის ტაბი გამოჩნდება პირადი ინფოს ზოლში.",
      "Заполните заявку для страны, где вы отдельно проводите туры. После модерации вкладка страны появится в полосе личной информации.",
    ),
    firstName: t("First name", "სახელი", "Имя"),
    lastName: t("Last name", "გვარი", "Фамилия"),
    country: t("Country", "ქვეყანა", "Страна"),
    address: t("Central office address", "ცენტრალური ოფისის მისამართი", "Адрес центрального офиса"),
    languages: t(
      "Languages available for client communication",
      "კლიენტთან კომუნიკაციისთვის ხელმისაწვდომი ენები",
      "Языки для общения с клиентом",
    ),
    countries: t("Operating country", "ოპერირების ქვეყანა", "Страна операций"),
    selectCountry: t("Select country", "აირჩიეთ ქვეყანა", "Выберите страну"),
    add: t("Add", "დამატება", "Добавить"),
    remove: t("Remove", "წაშლა", "Удалить"),
    countriesHelp: t(
      "Choose one country for this cabinet’s tours.",
      "აირჩიეთ ერთი ქვეყანა ამ კაბინეტის ტურებისთვის.",
      "Выберите одну страну для туров этого кабинета.",
    ),
    noCountries: t("No operating country set", "ოპერირების ქვეყანა არ არის მითითებული", "Страна операций не указана"),
    primaryPhone: t("Primary mobile phone", "ძირითადი მობილური ტელეფონის ნომერი", "Основной мобильный"),
    managerPhone: t("Secondary phone", "მეორე ტელეფონი", "Второй телефон"),
    phoneCodeRequired: t(
      "A country code is required. Choose it in the list and enter only the number.",
      "ქვეყნის კოდი აუცილებელია. აირჩიეთ სიიდან და ნომერში მხოლოდ ციფრები ჩაწერეთ.",
      "Код страны обязателен. Выберите его в списке и вводите только номер.",
    ),
    website: t("Website", "ვებსაიტი", "Сайт"),
    noWebsite: t("I don't have a website", "არ მაქვს ვებსაიტი", "У меня нет сайта"),
    submit: t("Submit for moderation", "განაცხადის გაგზავნა მოდერაციაზე", "Отправить на модерацию"),
    submitting: t("Sending…", "იგზავნება…", "Отправка…"),
    received: t("Application sent for moderation", "განაცხადი გაიგზავნა მოდერაციაზე", "Заявка отправлена на модерацию"),
    receivedBody: t(
      "After admin approval, this country’s cabinet appears on the personal-info bar.",
      "ადმინის დამტკიცების შემდეგ ამ ქვეყნის კაბინეტი გამოჩნდება პირადი ინფოს ზოლში.",
      "После одобрения админом кабинет этой страны появится в полосе личной информации.",
    ),
    done: t("Close", "დახურვა", "Закрыть"),
  };
}

export function PartnerCountryCabinetForm({
  open,
  onClose,
  onSubmitted,
  prefill,
  tourCabinet = false,
}: {
  open: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
  prefill?: CountryCabinetPrefill;
  tourCabinet?: boolean;
}) {
  const { locale } = useSurfaceDictionary();
  const t = tourCabinet ? tourCopyFor(locale) : copyFor(locale);
  const formRef = useRef<HTMLFormElement>(null);
  const defaultIso2 =
    prefill?.primaryIso2 && /^[A-Za-z]{2}$/.test(prefill.primaryIso2)
      ? prefill.primaryIso2.toUpperCase()
      : "GE";
  const [firstName, setFirstName] = useState(prefill?.firstName || "");
  const [lastName, setLastName] = useState(prefill?.lastName || "");
  const [officeCountry, setOfficeCountry] = useState(prefill?.officeCountry || "");
  const [address, setAddress] = useState(prefill?.address || "");
  const [languages, setLanguages] = useState<string[]>(
    prefill?.languages?.length ? prefill.languages : ["en"],
  );
  const [countryIso2s, setCountryIso2s] = useState<string[]>([]);
  const [addCountry, setAddCountry] = useState("");
  const [primaryPhone, setPrimaryPhone] = useState(prefill?.primaryPhone || "");
  const [primaryIso2, setPrimaryIso2] = useState(defaultIso2);
  const [primaryMessengers, setPrimaryMessengers] = useState<PartnerSocialPlatform[]>(
    prefill?.primaryMessengers?.length ? prefill.primaryMessengers : [],
  );
  const [managerPhone, setManagerPhone] = useState(prefill?.managerPhone || "");
  const [managerIso2, setManagerIso2] = useState(prefill?.managerIso2 || defaultIso2);
  const [managerMessengers, setManagerMessengers] = useState<PartnerSocialPlatform[]>(
    prefill?.managerMessengers?.length ? prefill.managerMessengers : [],
  );
  const [website, setWebsite] = useState(prefill?.website || "");
  const [noWebsite, setNoWebsite] = useState(!prefill?.website);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ok, setOk] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  if (!open) return null;

  const messengerLabels = Object.fromEntries(
    PARTNER_SOCIAL_PLATFORMS.map((item) => [item.value, item.label]),
  ) as Record<PartnerSocialPlatform, string>;

  const blocked = new Set((prefill?.blockedCountries || []).map((c) => c.toUpperCase()));

  const invalid = {
    firstName: !firstName.trim(),
    lastName: !lastName.trim(),
    officeCountry: !officeCountry.trim(),
    address: !address.trim(),
    languages: languages.length === 0,
    countries: countryIso2s.length !== 1,
    primaryPhone: !phoneOk(primaryPhone),
    primaryMessengers: primaryMessengers.length === 0,
    managerPhone: !phoneOk(managerPhone),
    managerMessengers: managerMessengers.length === 0,
    website: !noWebsite && !websiteOk(website),
  };
  const mark = (key: keyof typeof invalid) => showErrors && invalid[key];
  // A country is chosen in the list but not added yet. Point at Add, not the whole field.
  const countryWaitingAdd = mark("countries") && Boolean(addCountry);

  const addOperatingCountry = () => {
    const iso2 = addCountry.toUpperCase();
    if (!iso2 || countryIso2s.includes(iso2) || blocked.has(iso2)) return;
    setCountryIso2s([iso2]);
    setAddCountry("");
  };

  const removeOperatingCountry = (iso2: string) => {
    setCountryIso2s((current) => current.filter((item) => item !== iso2));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setShowErrors(true);
    if (Object.values(invalid).some(Boolean)) {
      requestAnimationFrame(() => {
        formRef.current
          ?.querySelector("[data-invalid='true']")
          ?.scrollIntoView({ block: "center", behavior: "smooth" });
      });
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/partners/country-cabinets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          officeCountry: officeCountry.trim(),
          address: address.trim(),
          clientLanguages: languages,
          countryIso2: countryIso2s[0],
          phone: nationalDigits(primaryPhone),
          phoneCountryIso2: primaryIso2,
          messengers: primaryMessengers,
          secondaryPhone: nationalDigits(managerPhone),
          secondaryPhoneCountryIso2: managerIso2,
          secondaryMessengers: managerMessengers,
          website: noWebsite ? "" : website.trim(),
          noWebsite,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (tourCabinet
              ? tourUi(locale, "Request failed", "მოთხოვნა ვერ შესრულდა", "Запрос не выполнен")
              : "Request failed"),
        );
      }
      setOk(true);
      onSubmitted?.();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tourCabinet
            ? tourUi(locale, "Request failed", "მოთხოვნა ვერ შესრულდა", "Запрос не выполнен")
            : "Request failed",
      );
    } finally {
      setLoading(false);
    }
  };

  // Portaled to body: the blurred sticky header would otherwise trap this fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-[230] flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex h-[100dvh] max-h-[100dvh] w-full max-w-5xl flex-col xl:max-w-6xl overflow-hidden rounded-none bg-[#f4f7fb] text-slate-900 shadow-2xl sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b bg-white px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2 className="break-words text-lg font-extrabold text-[#0b1f4b] sm:text-xl">{t.title}</h2>
            <p className="mt-1 text-xs text-slate-600 sm:text-sm">{t.help}</p>
          </div>
          <button type="button" className="min-h-10 shrink-0 px-2 text-sm font-semibold text-slate-500" onClick={onClose}>
            {t.close}
          </button>
        </div>
        {ok ? (
          <div className="space-y-3 p-6 text-center">
            <p className="text-lg font-bold text-emerald-800">{t.received}</p>
            <p className="mx-auto max-w-xl text-base leading-relaxed text-slate-600">{t.receivedBody}</p>
            <button type="button" className="min-h-11 rounded-xl bg-[#1d6fe8] px-5 py-2.5 font-bold text-white" onClick={onClose}>
              {t.done}
            </button>
          </div>
        ) : (
          <form
            ref={formRef}
            onSubmit={submit}
            noValidate
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
            {error ? <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p> : null}
            <div className="rounded-xl border border-slate-200 bg-[#eef3f8] p-3">
              <div className="grid gap-4 lg:grid-cols-2 lg:gap-5 xl:grid-cols-[1.35fr_1fr_0.8fr]">
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <TextField label={t.firstName} value={firstName} onChange={setFirstName} invalid={mark("firstName")} />
                    <TextField label={t.lastName} value={lastName} onChange={setLastName} invalid={mark("lastName")} />
                  </div>
                  <div>
                    {tourCabinet ? (
                      <label className="block">
                        <span className={cn("mb-1 block text-sm font-semibold", mark("officeCountry") ? "text-red-700" : "text-[#3a4553]")}>
                          {t.country} <span className="text-[#e11d48]">*</span>
                        </span>
                        <select
                          className={fieldClass(mark("officeCountry"))}
                          value={WORLD_COUNTRIES.find((country) => country.name === officeCountry)?.iso2 || ""}
                          onChange={(event) => {
                            const iso2 = event.target.value;
                            const name = WORLD_COUNTRIES.find((country) => country.iso2 === iso2)?.name || "";
                            setOfficeCountry(name);
                            if (!primaryPhone.trim()) setPrimaryIso2(iso2);
                            if (!managerPhone.trim()) setManagerIso2(iso2);
                          }}
                        >
                          <option value="">{t.selectCountry}</option>
                          {WORLD_COUNTRIES.map((country) => (
                            <option key={country.iso2} value={country.iso2}>
                              {tourCountryName(locale, country.iso2, country.name)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                    <ResidenceCountrySelect
                      label={t.country}
                      valueIso2={
                        WORLD_COUNTRIES.find((country) => country.name === officeCountry)?.iso2 || ""
                      }
                      onChange={(iso2, name) => {
                        setOfficeCountry(name);
                        if (!primaryPhone.trim()) setPrimaryIso2(iso2);
                        if (!managerPhone.trim()) setManagerIso2(iso2);
                      }}
                      locale={locale}
                      invalid={mark("officeCountry")}
                      placeholder={t.selectCountry}
                      required
                    />
                    )}
                  </div>
                  <TextField label={t.address} value={address} onChange={setAddress} invalid={mark("address")} />
                  <div data-invalid={mark("languages") ? "true" : undefined}>
                    <p className={cn("mb-1.5 text-sm font-semibold", mark("languages") ? "text-red-700" : "text-[#3a4553]")}>
                      {t.languages} <span className="text-[#e11d48]">*</span>
                    </p>
                    <div
                      className={cn(
                        "flex flex-wrap gap-1.5 rounded-md p-1",
                        mark("languages") && "border border-red-500 bg-red-50",
                      )}
                    >
                      {LOCALES.map((code) => {
                        const on = languages.includes(code);
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() =>
                              setLanguages((current) =>
                                current.includes(code) ? current.filter((item) => item !== code) : [...current, code],
                              )
                            }
                            className={cn(
                              "min-h-10 rounded-md border px-2.5 py-1 text-xs font-semibold lg:min-h-8",
                              on
                                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                                : "border-slate-200 bg-white text-slate-600",
                            )}
                          >
                            {LOCALE_LABELS[code as Locale]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div data-invalid={mark("countries") ? "true" : undefined}>
                    <p className={cn("mb-1.5 text-sm font-semibold", mark("countries") && !countryWaitingAdd ? "text-red-700" : "text-[#3a4553]")}>
                      {t.countries} <span className="text-[#e11d48]">*</span>
                    </p>
                    <p className="mb-2 text-xs text-slate-500">{t.countriesHelp}</p>
                    <div
                      className={cn(
                        "rounded-md",
                        mark("countries") && !countryWaitingAdd && "border border-red-500 bg-red-50 p-2",
                      )}
                    >
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <select
                          className="h-11 min-w-0 flex-1 rounded-md border border-[#c5ced8] bg-white px-3 text-base"
                          value={addCountry}
                          onChange={(event) => setAddCountry(event.target.value)}
                        >
                          <option value="">{t.selectCountry}</option>
                          {WORLD_COUNTRIES.filter(
                            (country) => !countryIso2s.includes(country.iso2) && !blocked.has(country.iso2),
                          ).map((country) => (
                            <option key={country.iso2} value={country.iso2}>
                              {tourCabinet ? tourCountryName(locale, country.iso2, country.name) : country.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!addCountry}
                          onClick={addOperatingCountry}
                          className={cn(
                            "min-h-11 rounded-md px-3 text-sm font-bold text-white",
                            countryWaitingAdd ? "bg-red-600 ring-2 ring-red-300" : "bg-[#28a745] disabled:opacity-45",
                          )}
                        >
                          {t.add}
                        </button>
                      </div>
                      {countryIso2s.length === 0 ? (
                        <p className={cn("text-sm", mark("countries") && !countryWaitingAdd ? "font-semibold text-red-700" : "text-slate-400")}>
                          {t.noCountries}
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {countryIso2s.map((iso2) => (
                            <li
                              key={iso2}
                              className="flex min-h-11 items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2"
                            >
                              <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                                <CountryFlag iso2={iso2} />
                                <span className="truncate">
                                  {tourCabinet ? tourCountryName(locale, iso2) : worldCountryName(iso2)}
                                </span>
                                <span className="text-xs font-medium text-slate-400">({iso2})</span>
                              </div>
                              <button
                                type="button"
                                className="min-h-10 shrink-0 text-xs font-semibold text-red-700"
                                onClick={() => removeOperatingCountry(iso2)}
                              >
                                {t.remove}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <PhoneRow
                    label={t.primaryPhone}
                    iso2={primaryIso2}
                    onIso2Change={setPrimaryIso2}
                    value={primaryPhone}
                    onChange={(value) => setPrimaryPhone(nationalOnly(primaryIso2, value))}
                    messengers={primaryMessengers}
                    onMessengers={setPrimaryMessengers}
                    messengerLabels={messengerLabels}
                    invalid={mark("primaryPhone")}
                    messengersInvalid={mark("primaryMessengers")}
                    hint={t.phoneCodeRequired}
                  />
                  <PhoneRow
                    label={t.managerPhone}
                    iso2={managerIso2}
                    onIso2Change={setManagerIso2}
                    value={managerPhone}
                    onChange={(value) => setManagerPhone(nationalOnly(managerIso2, value))}
                    messengers={managerMessengers}
                    onMessengers={setManagerMessengers}
                    messengerLabels={messengerLabels}
                    invalid={mark("managerPhone")}
                    messengersInvalid={mark("managerMessengers")}
                    hint={t.phoneCodeRequired}
                  />
                </div>

                {/* Third column on wide screens, a full-width row below on medium ones, so the form fits without scrolling. */}
                <div className="space-y-3 lg:col-span-2 xl:col-span-1">
                  <div data-invalid={mark("website") ? "true" : undefined}>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                      <p className={cn("text-sm font-semibold", mark("website") ? "text-red-700" : "text-[#3a4553]")}>
                        {t.website}
                        {noWebsite ? null : <span className="text-[#e11d48]"> *</span>}
                      </p>
                      <label className="flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          className="h-5 w-5 shrink-0 accent-sky-600"
                          checked={noWebsite}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setNoWebsite(checked);
                            if (checked) setWebsite("");
                          }}
                        />
                        <span>{t.noWebsite}</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      inputMode="url"
                      disabled={noWebsite}
                      aria-invalid={mark("website") || undefined}
                      aria-label={t.website}
                      className={cn(
                        fieldClass(mark("website")),
                        "mt-0 disabled:bg-slate-100 disabled:text-slate-400",
                      )}
                      value={noWebsite ? "" : website}
                      onChange={(event) => setWebsite(event.target.value)}
                    />
                  </div>
                </div>
              </div>
            </div>
            </div>
            <div className="shrink-0 border-t border-slate-200 bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            <button
              type="submit"
              disabled={loading}
              className="min-h-11 w-full rounded-xl bg-[#22c55e] py-3 text-base font-bold text-white hover:bg-[#16a34a] disabled:bg-slate-400"
            >
              {loading ? t.submitting : t.submit}
            </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

function TextField({
  label,
  value,
  onChange,
  invalid,
  type = "text",
  autoComplete,
  hint = "",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  type?: string;
  autoComplete?: string;
  hint?: string;
}) {
  return (
    <label
      data-invalid={invalid ? "true" : undefined}
      className={cn("block text-sm font-semibold", invalid ? "text-red-700" : "text-[#3a4553]")}
    >
      {label} <span className="text-[#e11d48]">*</span>
      <input
        type={type}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        className={fieldClass(invalid)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <span className="mt-1 block text-sm font-semibold text-red-700">{hint}</span> : null}
    </label>
  );
}

function PhoneRow({
  label,
  iso2,
  onIso2Change,
  value,
  onChange,
  messengers,
  onMessengers,
  messengerLabels,
  invalid,
  messengersInvalid,
  hint,
}: {
  label: string;
  iso2: string;
  onIso2Change: (iso2: string) => void;
  value: string;
  onChange: (value: string) => void;
  messengers: PartnerSocialPlatform[];
  onMessengers: (next: PartnerSocialPlatform[]) => void;
  messengerLabels: Record<PartnerSocialPlatform, string>;
  /** Number missing or malformed: the whole row turns red. */
  invalid: boolean;
  /** No messenger picked: only the messenger logos turn red. */
  messengersInvalid: boolean;
  hint: string;
}) {
  return (
    <div data-invalid={invalid || messengersInvalid ? "true" : undefined}>
      <p className={cn("mb-1.5 text-sm font-semibold", invalid ? "text-red-700" : "text-[#3a4553]")}>
        {label} <span className="text-[#e11d48]">*</span>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <DialCodeSelect iso2={iso2} label={label} onChange={onIso2Change} invalid={invalid} />
        <div
          className={cn(
            "flex min-h-12 min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border bg-white px-3 py-1.5",
            invalid ? "border-red-500 bg-red-50" : "border-[#c5ced8]",
          )}
        >
          <input
            className="min-h-11 min-w-0 flex-1 border-0 bg-transparent text-base outline-none"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            inputMode="tel"
            autoComplete="tel-national"
            aria-invalid={invalid || undefined}
            placeholder="555123456"
          />
          <PhoneMessengerIcons
            selected={messengers}
            onChange={onMessengers}
            labels={messengerLabels}
            invalid={messengersInvalid}
          />
        </div>
      </div>
      {invalid ? <p className="mt-1 text-sm font-semibold leading-snug text-red-700">{hint}</p> : null}
    </div>
  );
}
