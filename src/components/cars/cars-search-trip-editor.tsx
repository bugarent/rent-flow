"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Car, MapPin } from "lucide-react";
import { prefetchFullRoute } from "@/lib/client/prefetch-route";
import {
  compareSearchPlaces,
  LocationPicker,
  type LocationChoice,
  type SearchAirportOption,
} from "@/components/search/airport-search";
import { findSearchPlace, isCityLocationCode } from "@/lib/catalog/search-places";
import { returnPlacesForPickup, type CrossBorderReturnsData } from "@/lib/catalog/cross-border-returns";
import { placeLabel, regionName } from "@/lib/i18n/place-label";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { useCrossBorderReturns } from "@/components/search/use-cross-border-returns";
import { usePreferences } from "@/components/providers/preferences-context";
import { cn } from "@/lib/utils";
import {
  clampSearchPickup,
  isSearchPickupAllowed,
  searchEarliestPickupDate,
  searchPickupTimeZone,
} from "@/lib/bookings/search-pickup-time";
import { DEFAULT_AIRPORT_TIMEZONE } from "@/lib/datetime/airport-timezone";
import {
  SearchDateRangePicker,
  formatRangeDay,
  type DateRangeField,
} from "@/components/search/search-date-range-picker";

const SAME_AS_PICKUP = "SAME";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hours = String(Math.floor(i / 2)).padStart(2, "0");
  const minutes = i % 2 === 0 ? "00" : "30";
  return `${hours}:${minutes}`;
});

function splitDateTime(value: string): { date: string; time: string } {
  const raw = String(value || "").trim();
  if (!raw) return { date: "", time: "10:00" };
  const [datePart = "", timePart = "10:00"] = raw.includes("T") ? raw.split("T") : [raw, "10:00"];
  const time = timePart.slice(0, 5) || "10:00";
  return { date: datePart.slice(0, 10), time };
}

function clampDateToMin(value: string, min: string) {
  if (!value) return min;
  return value < min ? min : value;
}

function ChipShell({
  icon,
  hint,
  children,
  className,
}: {
  icon: ReactNode;
  hint: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-lg border border-sky-200/80 bg-[#e8f1fb] px-1.5 py-1.5 text-sm text-slate-800",
        className,
      )}
    >
      <div className="flex items-center gap-1">
        <span className="shrink-0 text-[#1d6fe8]">{icon}</span>
        <span className="truncate text-[9px] font-semibold uppercase tracking-wide text-slate-500">
          {hint}
        </span>
      </div>
      <div className="min-w-0 w-full">{children}</div>
    </div>
  );
}

const fieldClass =
  "w-full min-w-0 rounded-md border border-sky-200/70 bg-[#f4f9fd] px-2 py-1.5 text-sm font-semibold text-slate-800 outline-none focus:border-[#1d6fe8]";

/** Date chip that opens the shared pick-up → drop-off range calendar. */
const dateButtonClass =
  "inline-flex min-h-10 w-full min-w-0 flex-1 items-center justify-between gap-1 rounded-md border border-sky-200/70 bg-[#f4f9fd] px-2 py-1 text-left text-xs font-semibold text-slate-800 outline-none hover:border-[#1d6fe8]/60 focus:border-[#1d6fe8] sm:min-h-[1.875rem] sm:w-auto";

const timeFieldClass =
  "h-[1.875rem] w-full shrink-0 rounded-md sm:w-[4.5rem] border border-sky-200/70 bg-[#f4f9fd] px-1 text-xs font-semibold text-slate-800 outline-none focus:border-[#1d6fe8]";

const locationInputClass =
  "min-h-7 w-full min-w-0 truncate bg-transparent text-xs font-semibold text-slate-800 caret-[#1d6fe8] outline-none placeholder:font-medium placeholder:text-slate-400";

const locationBoxClass = "rounded-md border border-sky-200/70 bg-[#f4f9fd] px-1.5 py-0.5";

function buildCarsSearchQuery(input: {
  pickup: string;
  dropoff: string;
  pickupDate: string;
  dropoffDate: string;
  pickupTime: string;
  dropoffTime: string;
  category?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  pickupIsCity?: boolean;
  dropoffIsCity?: boolean;
  /** Country-wide browse (category link from home) while no pickup is chosen yet. */
  country?: string;
  timeZone: string;
}): string | null {
  const { pickup, pickupDate, dropoffDate, pickupTime, dropoffTime } = input;
  const country = input.country?.trim().toUpperCase() || "";
  if ((!pickup && !country) || !pickupDate || !dropoffDate) return null;
  const slot = clampSearchPickup(pickupDate, pickupTime, input.timeZone);
  const safePickupDate = slot.date;
  const safeDropoffDate = clampDateToMin(dropoffDate, safePickupDate);
  if (safeDropoffDate === safePickupDate && dropoffTime <= slot.time) return null;

  if (!pickup) {
    const params = new URLSearchParams({
      country,
      startDate: `${safePickupDate}T${slot.time}`,
      endDate: `${safeDropoffDate}T${dropoffTime}`,
      time: slot.time,
    });
    if (input.category?.trim()) params.set("category", input.category.trim());
    return params.toString();
  }

  const resolvedDropoff = input.dropoff === SAME_AS_PICKUP ? pickup : input.dropoff;
  const params = new URLSearchParams({
    pickup,
    dropoff: resolvedDropoff,
    startDate: `${safePickupDate}T${slot.time}`,
    endDate: `${safeDropoffDate}T${dropoffTime}`,
    time: slot.time,
  });
  if (input.category?.trim()) params.set("category", input.category.trim());
  if (input.pickupIsCity && input.pickupAddress?.trim()) {
    params.set("pickupAddress", input.pickupAddress.trim());
  }
  if (input.dropoffIsCity && input.dropoffAddress?.trim()) {
    params.set("dropoffAddress", input.dropoffAddress.trim());
  }
  return params.toString();
}

export function CarsSearchTripEditor({
  options,
  pickup: initialPickup,
  dropoff: initialDropoff,
  startDate: initialStart,
  endDate: initialEnd,
  pickupAddress: initialPickupAddress = "",
  dropoffAddress: initialDropoffAddress = "",
  category,
  country = "",
  filtersSlot,
  crossBorderReturns,
}: {
  options: SearchAirportOption[];
  country?: string;
  pickup: string;
  dropoff: string;
  startDate: string;
  endDate: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  category?: string;
  filtersSlot?: ReactNode;
  /** Other-country return places from explicit priced border-crossing routes. */
  crossBorderReturns?: CrossBorderReturnsData | Record<string, string[]>;
}) {
  const router = useRouter();
  const { dictionary, locale } = usePreferences();
  const returnsMap = useCrossBorderReturns(crossBorderReturns).returns;
  const [minPickupDate, setMinPickupDate] = useState("");
  const [calendarField, setCalendarField] = useState<DateRangeField | null>(null);
  const start = splitDateTime(initialStart);
  const end = splitDateTime(initialEnd);
  const syncingFromUrl = useRef(false);

  const [pickup, setPickup] = useState(initialPickup);
  const [dropoff, setDropoff] = useState(
    initialDropoff && initialDropoff !== initialPickup ? initialDropoff : SAME_AS_PICKUP,
  );
  const [pickupDate, setPickupDate] = useState(start.date);
  const [dropoffDate, setDropoffDate] = useState(() => (end.date < start.date ? start.date : end.date));
  const [pickupTime, setPickupTime] = useState(start.time);
  const [dropoffTime, setDropoffTime] = useState(end.time);
  const [pickupAddress, setPickupAddress] = useState(initialPickupAddress);
  const [dropoffAddress, setDropoffAddress] = useState(initialDropoffAddress);

  const zoneOf = (code: string) =>
    searchPickupTimeZone(code, (code && options.find((o) => o.iata === code)?.countryIso2) || country) ||
    DEFAULT_AIRPORT_TIMEZONE;
  const timeZone = zoneOf(pickup);
  const urlTimeZone = zoneOf(initialPickup);

  useEffect(() => {
    const slot = clampSearchPickup(pickupDate, pickupTime, timeZone);
    setMinPickupDate(searchEarliestPickupDate(timeZone));
    setPickupDate(slot.date);
    setPickupTime(slot.time);
    setDropoffDate((current) => (current < slot.date ? slot.date : current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeZone]);

  useEffect(() => {
    syncingFromUrl.current = true;
    const today = searchEarliestPickupDate(urlTimeZone);
    setPickup(initialPickup);
    setDropoff(
      initialDropoff && initialDropoff !== initialPickup ? initialDropoff : SAME_AS_PICKUP,
    );
    const nextStart = splitDateTime(initialStart);
    const nextEnd = splitDateTime(initialEnd);
    const slot = clampSearchPickup(nextStart.date ? clampDateToMin(nextStart.date, today) : "", nextStart.time, urlTimeZone);
    const nextPickup = slot.date;
    setPickupDate(nextPickup);
    setPickupTime(slot.time);
    setDropoffDate(clampDateToMin(nextEnd.date, nextPickup));
    setDropoffTime(nextEnd.time);
    setPickupAddress(initialPickupAddress);
    setDropoffAddress(initialDropoffAddress);
    const t = window.setTimeout(() => {
      syncingFromUrl.current = false;
    }, 0);
    return () => window.clearTimeout(t);
  }, [
    initialPickup,
    initialDropoff,
    initialStart,
    initialEnd,
    initialPickupAddress,
    initialDropoffAddress,
    urlTimeZone,
  ]);

  useEffect(() => {
    if (dropoffDate < pickupDate) setDropoffDate(pickupDate);
  }, [pickupDate, dropoffDate]);

  const activeCountryIso2 = useMemo(() => {
    const code = (pickup || initialPickup || "").trim().toUpperCase();
    if (!code) return country.trim().toUpperCase();
    const match = options.find((o) => o.iata.toUpperCase() === code);
    return match?.countryIso2?.trim().toUpperCase() || country.trim().toUpperCase();
  }, [options, pickup, initialPickup, country]);

  const { pickupChoices, dropoffChoices, useLocationGroups } = useMemo(() => {
    const preferred = activeCountryIso2;
    const scoped = preferred
      ? options.filter((o) => o.countryIso2?.toUpperCase() === preferred)
      : options;

    const map = new Map<string, LocationChoice>();
    for (const o of scoped) {
      map.set(o.iata, {
        value: o.iata,
        label: placeLabel(locale, o.label),
        kind: o.kind ?? (isCityLocationCode(o.iata) ? "city" : "airport"),
        countryIso2: o.countryIso2,
        country: o.country,
        carCount: o.carCount,
      });
    }
    const ensure = (code: string) => {
      const value = code.trim();
      if (!value || map.has(value) || value === SAME_AS_PICKUP) return;
      const fromAll = options.find((o) => o.iata === value);
      if (
        preferred &&
        fromAll?.countryIso2?.toUpperCase() &&
        fromAll.countryIso2.toUpperCase() !== preferred
      ) {
        return;
      }
      map.set(value, {
        value,
        label: fromAll?.label ? placeLabel(locale, fromAll.label) : value,
        kind: fromAll?.kind ?? (isCityLocationCode(value) ? "city" : "airport"),
        countryIso2: fromAll?.countryIso2,
        country: fromAll?.country,
      });
    };
    ensure(pickup);
    ensure(initialPickup);
    if (dropoff !== SAME_AS_PICKUP) ensure(dropoff);
    ensure(initialDropoff);

    const extraCodes = new Set(returnPlacesForPickup(returnsMap, pickup || initialPickup));
    for (const o of options) {
      if (!extraCodes.has(o.iata.toUpperCase()) || map.has(o.iata)) continue;
      map.set(o.iata, {
        value: o.iata,
        label: placeLabel(locale, o.label),
        kind: o.kind ?? (isCityLocationCode(o.iata) ? "city" : "airport"),
        countryIso2: o.countryIso2,
        country: o.country,
        carCount: o.carCount,
      });
    }
    for (const code of extraCodes) {
      if (map.has(code) || [...map.keys()].some((key) => key.toUpperCase() === code)) continue;
      const place = findSearchPlace(code);
      if (!place) continue;
      map.set(place.code, {
        value: place.code,
        label: placeLabel(locale, place.label),
        kind: place.kind,
        countryIso2: place.countryIso2,
        country: regionName(locale, place.countryIso2, worldCountryName(place.countryIso2)),
      });
    }

    const all = [...map.values()].sort((a, b) => {
      const countryOrder = (a.countryIso2 || "").localeCompare(b.countryIso2 || "");
      if (preferred && a.countryIso2?.toUpperCase() !== b.countryIso2?.toUpperCase()) {
        if (a.countryIso2?.toUpperCase() === preferred) return -1;
        if (b.countryIso2?.toUpperCase() === preferred) return 1;
        if (countryOrder) return countryOrder;
      }
      return compareSearchPlaces({ ...a, isCity: a.kind === "city" }, { ...b, isCity: b.kind === "city" });
    });
    const pickupOnly = all.filter(
      (choice) => !preferred || choice.countryIso2?.toUpperCase() === preferred || choice.value.toUpperCase() === pickup.toUpperCase(),
    );
    const airports = pickupOnly.filter((o) => o.kind === "airport");
    const cities = pickupOnly.filter((o) => o.kind === "city");
    const grouped = airports.length > 0 && cities.length > 0;
    return {
      pickupChoices: pickupOnly,
      dropoffChoices: [
        { value: SAME_AS_PICKUP, label: dictionary.home.sameAsPickup, kind: "special" as const },
        ...all,
      ],
      useLocationGroups: grouped,
    };
  }, [
    options,
    locale,
    activeCountryIso2,
    pickup,
    dropoff,
    initialPickup,
    initialDropoff,
    dictionary.home.sameAsPickup,
    returnsMap,
  ]);

  useEffect(() => {
    if (dropoff === SAME_AS_PICKUP || !activeCountryIso2) return;
    const codes = new Set(
      dropoffChoices.filter((choice) => choice.kind !== "special").map((choice) => choice.value.toUpperCase()),
    );
    if (!codes.has(dropoff.toUpperCase())) {
      setDropoff(SAME_AS_PICKUP);
      setDropoffAddress("");
    }
  }, [dropoff, activeCountryIso2, dropoffChoices]);

  const pickupOption = pickupChoices.find((o) => o.value === pickup);
  const resolvedDropoff = dropoff === SAME_AS_PICKUP ? pickup : dropoff;
  const dropoffOption = dropoffChoices.find((o) => o.value === resolvedDropoff);
  const pickupIsCity = Boolean(
    pickupOption && (pickupOption.kind === "city" || isCityLocationCode(pickupOption.value)),
  );
  const dropoffIsCity = Boolean(
    dropoffOption && (dropoffOption.kind === "city" || isCityLocationCode(dropoffOption.value)),
  );

  const draftQuery = useMemo(
    () =>
      buildCarsSearchQuery({
        pickup,
        dropoff,
        pickupDate,
        dropoffDate,
        pickupTime,
        dropoffTime,
        category,
        pickupAddress,
        dropoffAddress,
        pickupIsCity,
        dropoffIsCity,
        country,
        timeZone,
      }),
    [
      timeZone,
      country,
      pickup,
      dropoff,
      pickupDate,
      dropoffDate,
      pickupTime,
      dropoffTime,
      category,
      pickupAddress,
      dropoffAddress,
      pickupIsCity,
      dropoffIsCity,
    ],
  );

  const urlQuery = useMemo(() => {
    const startParts = splitDateTime(initialStart);
    const endParts = splitDateTime(initialEnd);
    const slot = clampSearchPickup(startParts.date, startParts.time, urlTimeZone);
    const safePickup = slot.date;
    const dropRaw =
      initialDropoff && initialDropoff !== initialPickup ? initialDropoff : SAME_AS_PICKUP;
    const urlPickupIsCity = (() => {
      const opt = options.find((o) => o.iata === initialPickup);
      return Boolean(opt && (opt.kind === "city" || isCityLocationCode(initialPickup)));
    })();
    const resolvedUrlDropoff = dropRaw === SAME_AS_PICKUP ? initialPickup : dropRaw;
    const urlDropoffIsCity = (() => {
      const opt = options.find((o) => o.iata === resolvedUrlDropoff);
      return Boolean(opt && (opt.kind === "city" || isCityLocationCode(resolvedUrlDropoff)));
    })();
    return buildCarsSearchQuery({
      pickup: initialPickup,
      dropoff: dropRaw,
      pickupDate: safePickup,
      dropoffDate: clampDateToMin(endParts.date, safePickup),
      pickupTime: slot.time,
      dropoffTime: endParts.time,
      category,
      pickupAddress: initialPickupAddress,
      dropoffAddress: initialDropoffAddress,
      pickupIsCity: urlPickupIsCity,
      dropoffIsCity: urlDropoffIsCity,
      country,
      timeZone: urlTimeZone,
    });
  }, [
    urlTimeZone,
    country,
    initialPickup,
    initialDropoff,
    initialStart,
    initialEnd,
    initialPickupAddress,
    initialDropoffAddress,
    category,
    options,
  ]);

  useEffect(() => {
    if (syncingFromUrl.current) return;
    if (!draftQuery || draftQuery === urlQuery) return;
    prefetchFullRoute(router, `/cars?${draftQuery}`);
    const timer = window.setTimeout(() => {
      router.push(`/cars?${draftQuery}`);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draftQuery, urlQuery, router]);

  return (
    <div className="space-y-2 rounded-xl border border-sky-200 bg-[#f3f8fc] px-2 py-2 shadow-sm">
      <div className="grid grid-cols-2 gap-1.5 pb-0.5 sm:flex sm:flex-nowrap sm:items-end sm:overflow-x-auto sm:[-ms-overflow-style:none] sm:[scrollbar-width:none] sm:[&::-webkit-scrollbar]:hidden">
        <ChipShell
          icon={<Car className="h-3 w-3" />}
          hint={dictionary.home.pickupLocation}
          className="sm:min-w-[12.5rem] sm:flex-1 sm:basis-0"
        >
          <div className={locationBoxClass}>
            <LocationPicker
              options={pickupChoices}
              value={pickup}
              onChange={(value) => {
                setPickup(value);
                if (!value) setPickupAddress("");
              }}
              placeholder={dictionary.home.selectPickup}
              required
              airportsGroup={useLocationGroups ? dictionary.home.airportsGroup : undefined}
              citiesGroup={useLocationGroups ? dictionary.home.citiesGroup : undefined}
              inputClassName={locationInputClass}
            />
          </div>
        </ChipShell>

        <ChipShell
          icon={<MapPin className="h-3 w-3" />}
          hint={dictionary.home.dropoffLocation}
          className="sm:min-w-[12.5rem] sm:flex-1 sm:basis-0"
        >
          <div className={locationBoxClass}>
            <LocationPicker
              options={dropoffChoices}
              value={dropoff}
              onChange={(value) => {
                setDropoff(value || SAME_AS_PICKUP);
                if (!value || value === SAME_AS_PICKUP) setDropoffAddress("");
              }}
              placeholder={dictionary.home.sameAsPickup}
              required
              restoreOnClear={SAME_AS_PICKUP}
              airportsGroup={useLocationGroups ? dictionary.home.airportsGroup : undefined}
              citiesGroup={useLocationGroups ? dictionary.home.citiesGroup : undefined}
              inputClassName={locationInputClass}
            />
          </div>
        </ChipShell>

        <ChipShell
          icon={<CalendarDays className="h-3 w-3" />}
          hint={dictionary.home.pickupDateShort}
          className="sm:min-w-[12.5rem] sm:flex-1 sm:basis-0"
        >
          <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:flex-nowrap sm:items-center">
            <button
              type="button"
              onClick={() => setCalendarField("pickup")}
              className={dateButtonClass}
              aria-label={dictionary.home.pickupDateShort}
            >
              <span className="truncate">{pickupDate ? formatRangeDay(pickupDate, locale) : "—"}</span>
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#1d6fe8]" aria-hidden />
            </button>
            <select
              value={pickupTime}
              onChange={(e) => {
                if (!isSearchPickupAllowed(pickupDate, e.target.value, timeZone)) return;
                setPickupTime(e.target.value);
              }}
              className={timeFieldClass}
              required
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t} disabled={!isSearchPickupAllowed(pickupDate, t, timeZone)}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </ChipShell>

        <ChipShell
          icon={<CalendarDays className="h-3 w-3" />}
          hint={dictionary.home.dropoffDateShort}
          className="sm:min-w-[12.5rem] sm:flex-1 sm:basis-0"
        >
          <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:flex-nowrap sm:items-center">
            <button
              type="button"
              onClick={() => setCalendarField("dropoff")}
              className={dateButtonClass}
              aria-label={dictionary.home.dropoffDateShort}
            >
              <span className="truncate">{dropoffDate ? formatRangeDay(dropoffDate, locale) : "—"}</span>
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#1d6fe8]" aria-hidden />
            </button>
            <select
              value={dropoffTime}
              onChange={(e) => setDropoffTime(e.target.value)}
              className={timeFieldClass}
              required
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t} disabled={dropoffDate === pickupDate && t <= pickupTime}>
                  {t}
                </option>
              ))}
            </select>
          </div>
        </ChipShell>

        {filtersSlot ? (
          <div className="col-span-2 flex items-center gap-1.5 [&>button]:w-full [&>button]:justify-center sm:shrink-0 sm:self-end sm:pb-0.5 sm:[&>button]:w-auto">
            {filtersSlot}
          </div>
        ) : null}
      </div>

      {pickupIsCity || dropoffIsCity ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {pickupIsCity ? (
            <label className="block text-sm">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {dictionary.home.pickupAddress}
              </span>
              <input
                type="text"
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder={dictionary.home.cityAddressHint}
                className={fieldClass}
              />
            </label>
          ) : null}
          {dropoffIsCity ? (
            <label className="block text-sm">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                {dictionary.home.dropoffAddress}
              </span>
              <input
                type="text"
                value={dropoffAddress}
                onChange={(e) => setDropoffAddress(e.target.value)}
                placeholder={dictionary.home.cityAddressHint}
                className={fieldClass}
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {calendarField ? (
        <SearchDateRangePicker
          initialField={calendarField}
          pickupDate={pickupDate}
          dropoffDate={dropoffDate}
          minDate={minPickupDate || searchEarliestPickupDate(timeZone)}
          locale={locale}
          pickupLabel={dictionary.home.pickupDateShort}
          dropoffLabel={dictionary.home.dropoffDateShort}
          closeLabel={dictionary.common.closeMenu}
          onClose={() => setCalendarField(null)}
          onApply={(range) => {
            const slot = clampSearchPickup(range.pickupDate, pickupTime, timeZone);
            setPickupDate(slot.date);
            setPickupTime(slot.time);
            setDropoffDate(clampDateToMin(range.dropoffDate, slot.date));
            setCalendarField(null);
          }}
        />
      ) : null}
    </div>
  );
}
