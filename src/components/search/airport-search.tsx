"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  Fragment,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { prefetchFullRoute } from "@/lib/client/prefetch-route";
import { CalendarDays, ChevronDown, Clock3, Globe, MapPin, Plane, PlaneTakeoff } from "lucide-react";
import type { CatalogAirport } from "@/lib/catalog/airports";
import { findSearchPlace, isCityLocationCode } from "@/lib/catalog/search-places";
import { defaultSearchDateRange } from "@/lib/catalog/default-search-dates";
import {
  clearPendingHomeCategory,
  HOME_CATEGORY_FOCUS_EVENT,
  HOME_RESET_EVENT,
  peekPendingHomeCategory,
  setHomeCountry,
  usePendingHomeCategoryName,
  usePendingHomeCategorySlug,
} from "@/lib/catalog/home-country-store";
import { cn } from "@/lib/utils";
import { knownText } from "@/lib/i18n/known-record-text";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { placeLabel, regionName } from "@/lib/i18n/place-label";
import { CountryFlag } from "@/components/ui/country-flag";
import { useSearchOptions } from "@/components/search/use-search-options";
import { useCrossBorderReturns } from "@/components/search/use-cross-border-returns";
import { usePreferences } from "@/components/providers/preferences-context";
import { CustomBookingStartModal, loadCustomBookingStartModal } from "@/components/layout/lazy-modals";
import { preloadProps } from "@/lib/client/preload";
import type { CustomBookingChannelsConfig } from "@/lib/catalog/custom-booking-channels";
import {
  addLocalIsoDays,
  clampPickupSelection,
  earliestPickupIsoDate,
  isPickupSlotAllowed,
  suggestPickupSelection,
} from "@/lib/bookings/lead-time";
import {
  returnPlacesForPickup,
  type CrossBorderReturnsData,
} from "@/lib/catalog/cross-border-returns";
import {
  SearchDateRangePicker,
  formatRangeDay,
  type DateRangeField,
} from "@/components/search/search-date-range-picker";

export type SearchAirportOption = {
  iata: string;
  label: string;
  country: string;
  countryIso2: string;
  isHub: boolean;
  kind?: "airport" | "city";
  /** Homepage individual-booking banner for this pickup. */
  individualBookingEnabled?: boolean;
  /** Live cars offered at this place; cities list by it, largest fleet first. */
  carCount?: number;
};

/** Airports first (popular rank, then name); cities after, largest fleet first. */
export function compareSearchPlaces(
  a: { label: string; isCity: boolean; rank?: number; carCount?: number },
  b: { label: string; isCity: boolean; rank?: number; carCount?: number },
) {
  if (a.isCity !== b.isCity) return a.isCity ? 1 : -1;
  if (a.isCity) {
    const diff = (b.carCount ?? 0) - (a.carCount ?? 0);
    if (diff) return diff;
  } else {
    const ar = a.rank ?? Number.POSITIVE_INFINITY;
    const br = b.rank ?? Number.POSITIVE_INFINITY;
    if (ar !== br) return ar - br;
  }
  return a.label.localeCompare(b.label, undefined, { sensitivity: "base" });
}

export function toSearchOptions(
  airports: CatalogAirport[],
  locale: keyof CatalogAirport["name"],
): SearchAirportOption[] {
  return airports.map((a) => ({
    iata: a.iata,
    label: `${a.name[locale] || a.name.en} (${a.iata})`,
    country: a.countryName[locale] || a.countryName.en,
    countryIso2: a.countryIso2.toUpperCase(),
    isHub: a.isHub,
    kind: "airport",
  }));
}

const SAME_AS_PICKUP = "SAME";

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hours = String(Math.floor(i / 2)).padStart(2, "0");
  const minutes = i % 2 === 0 ? "00" : "30";
  return `${hours}:${minutes}`;
});

function FieldShell({
  icon,
  children,
  tone = "dark",
}: {
  icon: ReactNode;
  children: ReactNode;
  /** `light` = bright shell for pickup/return location only; dates stay `dark`. */
  tone?: "dark" | "light";
}) {
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-1.5 rounded-lg border px-2 py-1 shadow-[0_1px_2px_rgba(15,23,42,0.08)] backdrop-blur-sm transition-colors sm:min-h-8",
        tone === "light"
          ? "border-white/60 bg-white/75 text-slate-800 focus-within:bg-white"
          : "border-white/70 bg-[#0b1f4b]/55 text-white focus-within:border-white focus-within:bg-[#0b1f4b]/70",
      )}
    >
      <span className={cn("shrink-0", tone === "light" ? "text-[#1A3B5D]/80" : "text-white/85")}>
        {icon}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type SearchCountry = { iso2: string; name: string };

function countriesFromOptions(options: SearchAirportOption[], locale: string): SearchCountry[] {
  const map = new Map<string, string>();
  for (const option of options) {
    const iso2 = option.countryIso2?.trim().toUpperCase();
    if (!iso2 || iso2.length !== 2) continue;
    if (!map.has(iso2)) {
      map.set(iso2, regionName(locale, iso2, option.country?.trim() || worldCountryName(iso2)));
    }
  }
  return [...map.entries()]
    .map(([iso2, name]) => ({ iso2, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

function CountryPicker({
  countries,
  value,
  onChange,
  locked,
}: {
  countries: SearchCountry[];
  value: string;
  onChange: (iso2: string) => void;
  locked: boolean;
}) {
  const { dictionary } = usePreferences();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const selected = countries.find((c) => c.iso2 === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return countries;
    return countries.filter((country) => {
      const hay = `${country.name} ${country.iso2}`.toLowerCase();
      return hay.includes(q);
    });
  }, [countries, query]);

  const placePanel = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.max(rect.width, 260);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const maxHeight = Math.min(340, Math.max(200, Math.max(spaceBelow, spaceAbove) - 16));
    const openUp = spaceBelow < 200 && spaceAbove > spaceBelow;
    const top = openUp
      ? Math.max(12, rect.top - maxHeight - 8)
      : Math.min(rect.bottom + 8, window.innerHeight - Math.min(maxHeight, spaceBelow) - 12);
    setPanelStyle({
      position: "fixed",
      left,
      width,
      maxHeight,
      zIndex: 250,
      top,
    });
  };

  useEffect(() => {
    if (!open || locked) return;
    setQuery("");
    placePanel();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
      window.scrollTo(scrollX, scrollY);
    });
    const onReposition = () => placePanel();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, locked]);

  const list =
    open && !locked
      ? createPortal(
          <div
            ref={panelRef}
            className="flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-2xl"
            style={panelStyle}
          >
            <div className="shrink-0 border-b border-emerald-200/80 bg-emerald-50 p-2">
              <input
                ref={searchRef}
                type="text"
                inputMode="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={(e) => e.currentTarget.focus({ preventScroll: true })}
                placeholder={dictionary.home.searchCountryPlaceholder}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className="w-full rounded-md border border-emerald-300 bg-emerald-100/80 px-3 py-2 text-sm font-medium text-emerald-950 outline-none placeholder:text-emerald-700/70 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-300/60"
                aria-label={dictionary.home.searchCountryPlaceholder}
              />
            </div>
            <ul role="listbox" className="min-h-0 flex-1 overflow-y-auto py-1">
              {filtered.length === 0 ? (
                <li className="px-3 py-3 text-sm text-slate-500">{dictionary.home.noCountriesFound}</li>
              ) : (
                filtered.map((country) => (
                  <li key={country.iso2}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={country.iso2 === value}
                      onClick={() => {
                        onChange(country.iso2);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm hover:bg-slate-50 ${
                        country.iso2 === value ? "bg-sky-50 font-semibold text-sky-950" : "text-slate-800"
                      }`}
                    >
                      <span className="min-w-0 flex-1 truncate">{country.name}</span>
                      <CountryFlag iso2={country.iso2} title={country.name} />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        disabled={locked}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (!locked) setOpen((prev) => !prev);
        }}
        className="flex min-h-8 w-full items-center gap-2 bg-transparent text-sm font-medium text-slate-800 outline-none disabled:cursor-default"
      >
        <span className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <Globe className="h-4 w-4 shrink-0 text-[#1A3B5D]/80" />
          {selected ? (
            <>
              <span className="truncate">{selected.name}</span>
              <CountryFlag iso2={selected.iso2} title={selected.name} />
            </>
          ) : (
            <span className="truncate text-slate-500">{dictionary.home.searchCountryPlaceholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 transition-transform ${
            open ? "rotate-180 text-[#e67e22]" : "text-[#e67e22]"
          }`}
          strokeWidth={2.75}
          aria-hidden
        />
      </button>
      {list}
    </div>
  );
}

function clampDateToMin(value: string, min: string) {
  if (!value) return min;
  return value < min ? min : value;
}

function DateTimeField({
  dateLabel,
  timeLabel,
  time,
  onOpenCalendar,
  onTimeChange,
  isTimeDisabled,
}: {
  dateLabel: string;
  timeLabel: string;
  time: string;
  onOpenCalendar: () => void;
  onTimeChange: (value: string) => void;
  isTimeDisabled?: (value: string) => boolean;
}) {
  return (
    <FieldShell icon={<CalendarDays className="h-3.5 w-3.5" />}>
      <div className="flex min-w-0 flex-1 flex-nowrap items-center gap-1">
        <button
          type="button"
          onClick={onOpenCalendar}
          className="min-h-7 min-w-0 flex-1 truncate bg-transparent py-0 text-left text-sm font-medium text-slate-800 outline-none"
        >
          {dateLabel}
        </button>
        <span className="h-4 w-px shrink-0 bg-slate-200" aria-hidden />
        <Clock3 className="h-3.5 w-3.5 shrink-0 text-[#1A3B5D]/80" aria-hidden />
        <select
          value={time}
          aria-label={timeLabel}
          onChange={(e) => onTimeChange(e.target.value)}
          className="min-h-7 w-[4.75rem] shrink-0 bg-transparent text-sm font-medium text-slate-800 outline-none"
          required
        >
          {TIME_OPTIONS.map((value) => (
            <option key={value} value={value} disabled={isTimeDisabled?.(value)}>
              {value}
            </option>
          ))}
        </select>
      </div>
    </FieldShell>
  );
}

export type LocationChoice = {
  value: string;
  label: string;
  kind?: "airport" | "city" | "special";
  countryIso2?: string;
  country?: string;
  /** Lower ranks list first within their group (popular airports); unranked sort by label. */
  rank?: number;
  carCount?: number;
  /** Cheapest explicit cross-border return fee for this place (EUR), when known. */
  crossBorderFeeEur?: number;
};

function isCityChoice(option: LocationChoice) {
  return option.kind === "city" || isCityLocationCode(option.value);
}

function compareLocationChoices(a: LocationChoice, b: LocationChoice) {
  return compareSearchPlaces({ ...a, isCity: isCityChoice(a) }, { ...b, isCity: isCityChoice(b) });
}

/** Prefix-only match: empty query matches nothing (type to reveal). */
function locationMatchesQuery(option: LocationChoice, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  const label = option.label.trim().toLowerCase();
  const code = option.value.trim().toLowerCase();
  const iso2 = (option.countryIso2 || "").trim().toLowerCase();
  if (label.startsWith(q) || code.startsWith(q) || (q.length === 2 && iso2 === q)) {
    return true;
  }
  return label.split(/[\s·,—\-()/]+/).some((part) => part.length > 0 && part.startsWith(q));
}

type CountryLocationGroup = {
  iso2: string;
  name: string;
  airports: LocationChoice[];
  cities: LocationChoice[];
};

function groupLocationsByCountry(options: LocationChoice[]): {
  special: LocationChoice[];
  countries: CountryLocationGroup[];
  ungrouped: LocationChoice[];
} {
  const special: LocationChoice[] = [];
  const ungrouped: LocationChoice[] = [];
  const byIso = new Map<string, CountryLocationGroup>();
  const countryOrder: string[] = [];

  for (const option of options) {
    if (option.kind === "special") {
      special.push(option);
      continue;
    }
    const iso2 = option.countryIso2?.trim().toUpperCase() || "";
    if (iso2.length !== 2) {
      ungrouped.push(option);
      continue;
    }
    let group = byIso.get(iso2);
    if (!group) {
      group = {
        iso2,
        name: option.country?.trim() || worldCountryName(iso2),
        airports: [],
        cities: [],
      };
      byIso.set(iso2, group);
      countryOrder.push(iso2);
    }
    if (isCityChoice(option)) {
      group.cities.push(option);
    } else {
      group.airports.push(option);
    }
  }

  const countries = countryOrder.map((iso2) => {
    const group = byIso.get(iso2)!;
    group.airports.sort(compareLocationChoices);
    group.cities.sort(compareLocationChoices);
    return group;
  });
  return { special, countries, ungrouped };
}

export function LocationPicker({
  options,
  value,
  onChange,
  placeholder,
  required,
  airportsGroup,
  citiesGroup,
  emptyMessage,
  restoreOnClear,
  inputClassName,
  ariaLabel,
  tone = "dark",
}: {
  options: LocationChoice[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel?: string;
  required?: boolean;
  airportsGroup?: string;
  citiesGroup?: string;
  emptyMessage?: string;
  /** If the field is left empty after search, restore this value (e.g. same-as-pickup). */
  restoreOnClear?: string;
  inputClassName?: string;
  /** Match FieldShell: light for pickup/return location fields only. */
  tone?: "dark" | "light";
}) {
  const light = tone === "light";
  const { dictionary } = usePreferences();
  const resolvedEmpty = emptyMessage ?? dictionary.home.noLocationsFound;
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState("");
  const [panelStyle, setPanelStyle] = useState<CSSProperties>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const valueRef = useRef(value);
  const restoreRef = useRef(restoreOnClear);
  const onChangeRef = useRef(onChange);
  const listId = useId();
  useLayoutEffect(() => {
    valueRef.current = value;
    restoreRef.current = restoreOnClear;
    onChangeRef.current = onChange;
  });
  const selected = options.find((o) => o.value === value);
  const typedQuery = query.trim();
  const showSuggestions = open && typedQuery.length > 0;

  const filtered = useMemo(
    () => options.filter((option) => locationMatchesQuery(option, query)),
    [options, query],
  );

  const grouped = useMemo(() => groupLocationsByCountry(filtered), [filtered]);
  const useCountryGroups = grouped.countries.length > 0;
  const airportFiltered = filtered.filter((o) => o.kind === "airport");
  const cityFiltered = filtered.filter((o) => o.kind === "city");
  const specialFiltered = filtered.filter((o) => o.kind === "special");
  const plainFiltered = filtered.filter((o) => !o.kind);
  const useKindGroups =
    !useCountryGroups &&
    Boolean(airportsGroup && citiesGroup) &&
    airportFiltered.length > 0 &&
    cityFiltered.length > 0;

  const placePanel = () => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(Math.max(rect.width, 380), window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12);
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const maxHeight = Math.min(420, Math.max(220, Math.max(spaceBelow, spaceAbove) - 12));
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const top = openUp
      ? Math.max(12, rect.top - maxHeight - 8)
      : Math.min(rect.bottom + 6, window.innerHeight - Math.min(maxHeight, spaceBelow) - 12);
    setPanelStyle({
      position: "fixed",
      left,
      width,
      maxHeight,
      zIndex: 250,
      top,
    });
  };

  const endEditing = () => {
    setOpen(false);
    setFocused(false);
    setQuery("");
    if (!valueRef.current && restoreRef.current) onChangeRef.current(restoreRef.current);
  };

  const closePanel = () => {
    endEditing();
  };

  useEffect(() => {
    if (!showSuggestions) return;
    placePanel();
    const onReposition = () => placePanel();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      endEditing();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        endEditing();
        inputRef.current?.blur();
      }
    };
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showSuggestions]);

  useEffect(() => {
    if (!focused || showSuggestions) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      endEditing();
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [focused, showSuggestions]);

  const displayValue = focused || open ? query : selected?.label ?? "";

  const pick = (next: string) => {
    onChange(next);
    setQuery("");
    setOpen(false);
    setFocused(false);
    inputRef.current?.blur();
  };

  const renderOption = (option: LocationChoice, flagIso2?: string) => {
    const iso2 = (flagIso2 || option.countryIso2 || "").trim().toUpperCase();
    const isAirport = option.kind === "airport" || (option.kind !== "city" && option.kind !== "special" && !isCityChoice(option));
    return (
      <li key={option.value}>
        <button
          type="button"
          role="option"
          aria-selected={option.value === value}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => pick(option.value)}
          className={cn(
            "flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-xs leading-snug",
            light
              ? option.value === value
                ? "bg-sky-50 font-semibold text-sky-950 hover:bg-slate-50"
                : "font-medium text-slate-800 hover:bg-slate-50"
              : option.value === value
                ? "bg-white/15 font-semibold text-white hover:bg-white/10"
                : "font-medium text-white/90 hover:bg-white/10",
          )}
        >
          {iso2 ? <CountryFlag iso2={iso2} className="h-3 w-4 shrink-0" /> : null}
          <span className="min-w-0 flex-1 whitespace-normal break-words">
            {option.label}
            {isAirport ? (
              <Plane
                className={cn(
                  "ml-1 inline-block h-3.5 w-3.5 translate-y-[-1px]",
                  light ? "text-sky-700" : "text-sky-300",
                )}
                aria-hidden
              />
            ) : null}
          </span>
        </button>
      </li>
    );
  };

  const renderCountryBlocks = () => (
    <>
      {grouped.special.map((option) => renderOption(option))}
      {grouped.countries.map((country) => (
        <Fragment key={`country-${country.iso2}`}>
          {country.airports.map((option) => renderOption(option, country.iso2))}
          {country.cities.map((option) => renderOption(option, country.iso2))}
        </Fragment>
      ))}
      {grouped.ungrouped.map((option) => renderOption(option))}
    </>
  );

  const list =
    showSuggestions
      ? createPortal(
          <div
            ref={panelRef}
            className={cn(
              "flex flex-col overflow-hidden rounded-lg border text-left shadow-2xl",
              light
                ? "border-white/60 bg-white/95 text-slate-800 backdrop-blur-sm"
                : "border-white/70 bg-[#0b1f4b]/92 text-white backdrop-blur-md",
            )}
            style={panelStyle}
          >
            <ul id={listId} role="listbox" className="min-h-0 flex-1 overflow-y-auto py-0.5">
              {filtered.length === 0 ? (
                <li className={cn("px-2.5 py-2 text-xs", light ? "text-slate-500" : "text-white/65")}>
                  {resolvedEmpty}
                </li>
              ) : useCountryGroups ? (
                renderCountryBlocks()
              ) : useKindGroups ? (
                <>
                  {specialFiltered.map((option) => renderOption(option))}
                  {airportFiltered.length ? (
                    <li
                      className={cn(
                        "px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide",
                        light ? "text-slate-500" : "text-white/55",
                      )}
                    >
                      {airportsGroup}
                    </li>
                  ) : null}
                  {airportFiltered.map((option) => renderOption(option))}
                  {cityFiltered.length ? (
                    <li
                      className={cn(
                        "px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide",
                        light ? "text-slate-500" : "text-white/55",
                      )}
                    >
                      {citiesGroup}
                    </li>
                  ) : null}
                  {cityFiltered.map((option) => renderOption(option))}
                </>
              ) : (
                [...specialFiltered, ...airportFiltered, ...cityFiltered, ...plainFiltered].map(
                  (option) => renderOption(option),
                )
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className="relative flex min-w-0 flex-1 items-center gap-1">
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={showSuggestions}
        aria-controls={showSuggestions ? listId : undefined}
        aria-autocomplete="list"
        aria-haspopup="listbox"
        value={displayValue}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        required={required && !value}
        onFocus={() => {
          setFocused(true);
          setQuery("");
          setOpen(false);
        }}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setFocused(true);
          if (value) onChange("");
          if (next.trim()) {
            setOpen(true);
            requestAnimationFrame(() => placePanel());
          } else {
            setOpen(false);
          }
        }}
        onClick={() => {
          setFocused(true);
          if (!query.trim()) setOpen(false);
        }}
        className={
          inputClassName ||
          (light
            ? "min-h-8 w-full min-w-0 bg-transparent text-sm font-semibold text-black caret-[#e67e22] outline-none placeholder:font-semibold placeholder:text-black/85"
            : "min-h-8 w-full min-w-0 bg-transparent text-sm font-semibold text-white caret-emerald-300 outline-none placeholder:font-semibold placeholder:text-white/75")
        }
      />
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 cursor-pointer transition-transform",
          showSuggestions && "rotate-180",
          light ? "text-[#e67e22]" : "text-white/80",
        )}
        strokeWidth={2.75}
        aria-hidden
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if (showSuggestions || focused) {
            closePanel();
            inputRef.current?.blur();
            return;
          }
          inputRef.current?.focus();
        }}
      />
      {list}
    </div>
  );
}

export function AirportSearch({
  options: serverOptions,
  onPickupChange,
  customBookingChannels,
  popularIatas = [],
  crossBorderReturns,
}: {
  options: SearchAirportOption[];
  onPickupChange?: (pickupIata: string) => void;
  customBookingChannels?: CustomBookingChannelsConfig;
  /** Homepage popular airports order — these list first in the selected country. */
  popularIatas?: string[];
  /**
   * Other-country places from partners with border-crossing ON and an explicit
   * priced return route. Shown only in the return list.
   */
  crossBorderReturns?: CrossBorderReturnsData | Record<string, string[]>;
}) {
  const router = useRouter();
  const options = useSearchOptions(serverOptions);
  const crossBorder = useCrossBorderReturns(crossBorderReturns);
  const returnsMap = crossBorder.returns;
  const returnFees = crossBorder.fees;
  const popularKey = popularIatas.map((code) => code.trim().toUpperCase()).join(",");
  const popularRank = useMemo(() => {
    const map = new Map<string, number>();
    popularKey.split(",").forEach((code, index) => {
      if (code && !map.has(code)) map.set(code, index);
    });
    return map;
  }, [popularKey]);
  const { dictionary, locale, formatPrice } = usePreferences();
  const countries = useMemo(() => countriesFromOptions(options, locale), [options, locale]);
  const locked = countries.length <= 1;
  // Empty until the visitor picks a country or a place; a single-country site needs no choice.
  const [countryIso2, setCountryIso2] = useState(() => (locked ? countries[0]?.iso2 || "" : ""));
  const pendingCategorySlug = usePendingHomeCategorySlug();
  const pendingCategoryName = usePendingHomeCategoryName();
  const [searchAttention, setSearchAttention] = useState(false);

  useEffect(() => {
    const onFocus = () => {
      setSearchAttention(true);
      window.setTimeout(() => setSearchAttention(false), 4200);
    };
    const onReset = () => setSearchAttention(false);
    window.addEventListener(HOME_CATEGORY_FOCUS_EVENT, onFocus);
    window.addEventListener(HOME_RESET_EVENT, onReset);
    return () => {
      window.removeEventListener(HOME_CATEGORY_FOCUS_EVENT, onFocus);
      window.removeEventListener(HOME_RESET_EVENT, onReset);
    };
  }, []);

  // All places in one picker (no separate country field); country follows the chosen pickup.
  const locations = useMemo(() => {
    const rankOf = (o: SearchAirportOption) =>
      popularRank.get(String(o.iata || "").toUpperCase()) ?? Number.POSITIVE_INFINITY;
    const place = (o: SearchAirportOption) => ({
      label: o.label,
      isCity: o.kind === "city" || isCityLocationCode(o.iata),
      rank: rankOf(o),
      carCount: o.carCount,
    });
    return [...options].sort((a, b) => compareSearchPlaces(place(a), place(b)));
  }, [options, popularRank]);

  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState(SAME_AS_PICKUP);
  const [differentDropoff, setDifferentDropoff] = useState(false);
  const [searchMode, setSearchMode] = useState<"cars" | "tours">("cars");
  const [tourDestination, setTourDestination] = useState("");
  const [minPickupDate, setMinPickupDate] = useState("");
  const [pickupDate, setPickupDate] = useState(() => defaultSearchDateRange().pickupDate);
  const [dropoffDate, setDropoffDate] = useState(() => defaultSearchDateRange().dropoffDate);
  const [pickupTime, setPickupTime] = useState("10:00");
  const [dropoffTime, setDropoffTime] = useState("10:00");

  useEffect(() => {
    // Auto time = min booking lead + 1h; guest can still pick any legal hour later.
    const slot = suggestPickupSelection(pickupDate, TIME_OPTIONS);
    setMinPickupDate(earliestPickupIsoDate());
    setPickupDate(slot.date);
    setPickupTime(slot.time);
    setDropoffDate(addLocalIsoDays(slot.date, 3));
    // Clock-based lead time is applied after mount so server and client markup match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [customBookingOpen, setCustomBookingOpen] = useState(false);
  const [customBookingMounted, setCustomBookingMounted] = useState(false);
  const [calendarField, setCalendarField] = useState<DateRangeField | null>(null);

  useEffect(() => {
    if (dropoffDate < pickupDate) setDropoffDate(pickupDate);
  }, [pickupDate, dropoffDate]);

  useEffect(() => {
    onPickupChange?.(pickup);
  }, [pickup, onPickupChange]);

  useEffect(() => {
    if (!countries.length) return;
    if (locked && countryIso2 !== countries[0].iso2) {
      setCountryIso2(countries[0].iso2);
      return;
    }
    if (countryIso2 && !countries.some((c) => c.iso2 === countryIso2)) setCountryIso2("");
  }, [countries, countryIso2, locked]);

  // Picking a place first selects its country, so the rest of the page follows it.
  useEffect(() => {
    if (countryIso2 || !pickup) return;
    const iso2 = options.find((o) => o.iata === pickup)?.countryIso2?.toUpperCase();
    if (iso2) setCountryIso2(iso2);
  }, [pickup, countryIso2, options]);

  useEffect(() => {
    setHomeCountry(countryIso2);
  }, [countryIso2]);

  const crossBorderCodes = useMemo(
    () => new Set(returnPlacesForPickup(returnsMap, pickup)),
    [returnsMap, pickup],
  );

  // Pickup stays in the selected country. Return may also be another country
  // when the same partner switched that place on.
  useEffect(() => {
    const codes = new Set(locations.map((o) => o.iata.toUpperCase()));
    if (pickup && !codes.has(pickup.toUpperCase())) {
      setPickup(locations[0]?.iata || "");
      setPickupAddress("");
    }
    if (
      dropoff &&
      dropoff !== SAME_AS_PICKUP &&
      !codes.has(dropoff.toUpperCase()) &&
      !crossBorderCodes.has(dropoff.toUpperCase())
    ) {
      setDropoff(differentDropoff ? "" : SAME_AS_PICKUP);
      setDropoffAddress("");
    }
  }, [locations, pickup, dropoff, crossBorderCodes, differentDropoff]);

  const pickupOption = locations.find((o) => o.iata === pickup);
  const dropoffCode = dropoff === SAME_AS_PICKUP ? pickup : dropoff;
  const dropoffOption = options.find((o) => o.iata.toUpperCase() === dropoffCode.toUpperCase());
  const pickupIsCity = Boolean(
    pickupOption && (pickupOption.kind === "city" || isCityLocationCode(pickupOption.iata)),
  );
  const dropoffIsCity = Boolean(
    dropoffOption && (dropoffOption.kind === "city" || isCityLocationCode(dropoffOption.iata)),
  );
  const airportOptions = locations.filter((o) => o.kind !== "city" && !isCityLocationCode(o.iata));
  const cityOptions = locations.filter((o) => o.kind === "city" || isCityLocationCode(o.iata));
  const useLocationGroups = airportOptions.length > 0 && cityOptions.length > 0;
  const locationChoices = useMemo<LocationChoice[]>(() => {
    const mapOption = (o: SearchAirportOption): LocationChoice => ({
      value: o.iata,
      label: placeLabel(locale, o.label),
      kind:
        o.kind === "city" || isCityLocationCode(o.iata)
          ? "city"
          : o.kind === "airport"
            ? "airport"
            : undefined,
      countryIso2: o.countryIso2,
      country: regionName(locale, o.countryIso2, o.country || worldCountryName(o.countryIso2)),
      rank: isCityLocationCode(o.iata) ? undefined : popularRank.get(String(o.iata || "").toUpperCase()),
      carCount: o.carCount,
    });
    return locations.map(mapOption);
  }, [locations, locale, popularRank]);
  const crossBorderChoices = useMemo<LocationChoice[]>(() => {
    if (!crossBorderCodes.size) return [];
    const pickupKey = String(pickup || "").trim().toUpperCase();
    const feesForPickup = pickupKey ? returnFees[pickupKey] || {} : {};
    const feeFor = (code: string) => {
      const key = code.trim().toUpperCase();
      const fee = feesForPickup[key];
      return typeof fee === "number" && Number.isFinite(fee) ? Math.max(0, fee) : undefined;
    };
    const withFeeLabel = (base: string, fee?: number) => {
      if (fee == null) return base;
      if (fee <= 0) {
        return locale === "ka" ? `${base} · უფასო დაბრუნება` : locale === "ru" ? `${base} · бесплатный возврат` : `${base} · free return`;
      }
      return `${base} · ${formatPrice(fee)}`;
    };
    const have = new Set(locationChoices.map((choice) => choice.value.toUpperCase()));
    const byCode = new Map<string, LocationChoice>();
    for (const o of options) {
      const code = o.iata.toUpperCase();
      if (!crossBorderCodes.has(code) || have.has(code) || byCode.has(code)) continue;
      const fee = feeFor(code);
      byCode.set(code, {
        value: o.iata,
        label: withFeeLabel(placeLabel(locale, o.label), fee),
        kind:
          o.kind === "city" || isCityLocationCode(o.iata)
            ? "city"
            : o.kind === "airport"
              ? "airport"
              : undefined,
        countryIso2: o.countryIso2,
        country: regionName(locale, o.countryIso2, o.country || worldCountryName(o.countryIso2)),
        carCount: o.carCount,
        crossBorderFeeEur: fee,
      });
    }
    // Routes may target a return-only place not in the bookable pickup list.
    for (const code of crossBorderCodes) {
      if (have.has(code) || byCode.has(code)) continue;
      const place = findSearchPlace(code);
      if (!place) continue;
      const fee = feeFor(place.code);
      byCode.set(place.code.toUpperCase(), {
        value: place.code,
        label: withFeeLabel(placeLabel(locale, place.label), fee),
        kind: place.kind === "city" ? "city" : "airport",
        countryIso2: place.countryIso2,
        country: regionName(locale, place.countryIso2, worldCountryName(place.countryIso2)),
        crossBorderFeeEur: fee,
      });
    }
    return [...byCode.values()].sort((a, b) => {
      const country = (a.countryIso2 || "").localeCompare(b.countryIso2 || "");
      if (country) return country;
      return compareSearchPlaces(
        {
          label: a.label,
          isCity: a.kind === "city" || isCityLocationCode(a.value),
          carCount: a.carCount,
        },
        {
          label: b.label,
          isCity: b.kind === "city" || isCityLocationCode(b.value),
          carCount: b.carCount,
        },
      );
    });
  }, [options, locationChoices, crossBorderCodes, locale, pickup, returnFees, formatPrice]);
  const dropoffChoices = useMemo<LocationChoice[]>(
    () => [...locationChoices, ...crossBorderChoices],
    [locationChoices, crossBorderChoices],
  );
  const showIndividualBooking = Boolean(
    pickup && customBookingChannels && pickupOption?.individualBookingEnabled === true,
  );

  useEffect(() => {
    if (!showIndividualBooking) setCustomBookingOpen(false);
  }, [showIndividualBooking]);
  const ctaButtonClass =
    "flex min-h-10 min-w-0 w-full items-center justify-center rounded-lg bg-[#15803d] px-3 py-2 text-center text-[11px] font-extrabold uppercase leading-tight tracking-wide text-white shadow-[0_3px_10px_rgba(21,128,61,0.28)] hover:bg-[#166534] sm:min-h-9 sm:px-4 sm:text-sm";

  /** Results URL for the current form, or null while the trip is incomplete. */
  const searchHref = (): string | null => {
    if (!pickup) return null;
    const safeSlot = clampPickupSelection(pickupDate, pickupTime, TIME_OPTIONS);
    const safePickupDate = safeSlot.date;
    const safeDropoffDate = clampDateToMin(dropoffDate, safePickupDate);
    const safePickupTime = safeSlot.time;
    if (safeDropoffDate === safePickupDate && dropoffTime <= safePickupTime) return null;
    if (differentDropoff && (!dropoff || dropoff === SAME_AS_PICKUP)) return null;
    const drop = differentDropoff ? dropoff : pickup;
    const startDate = `${safePickupDate}T${safePickupTime}`;
    const endDate = `${safeDropoffDate}T${dropoffTime}`;
    const params = new URLSearchParams({ pickup, dropoff: drop, startDate, endDate, time: safePickupTime });
    if (pickupIsCity && pickupAddress.trim()) params.set("pickupAddress", pickupAddress.trim());
    if (differentDropoff && dropoffIsCity && dropoffAddress.trim()) params.set("dropoffAddress", dropoffAddress.trim());
    const category = peekPendingHomeCategory().slug || pendingCategorySlug;
    if (category) params.set("category", category);
    return `/cars?${params.toString()}`;
  };

  const scrollToTours = () => {
    const target = document.getElementById("tours");
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (typeof window === "undefined") return;
    window.location.hash = "tours";
    let tries = 0;
    const id = window.setInterval(() => {
      tries += 1;
      const node = document.getElementById("tours");
      if (node) {
        node.scrollIntoView({ behavior: "smooth", block: "start" });
        window.clearInterval(id);
      } else if (tries >= 40) {
        window.clearInterval(id);
      }
    }, 100);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchMode === "tours") {
      scrollToTours();
      return;
    }
    const href = searchHref();
    if (!href) {
      setSearchAttention(true);
      window.setTimeout(() => setSearchAttention(false), 4200);
      return;
    }
    clearPendingHomeCategory();
    router.push(href);
  };

  const categoryHint = pendingCategorySlug
    ? knownText(
        locale,
        "Choose country, location and dates, then search — {category} cars at that place will show if available.",
      ).replace("{category}", pendingCategoryName || pendingCategorySlug)
    : "";

  const prefetchSearch = () => {
    const href = searchHref();
    if (href) prefetchFullRoute(router, href);
  };

  const fieldClass =
    "w-full min-w-0 bg-transparent text-sm font-medium text-white outline-none placeholder:text-white/70 [appearance:auto]";
  const labelClass =
    "mb-0.5 block text-left text-[10px] font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(2,6,23,0.7)] sm:text-[11px]";
  const labelBelowClass =
    "mt-1 block text-left text-[10px] font-semibold leading-none text-white/95 [text-shadow:0_1px_2px_rgba(2,6,23,0.7)] sm:text-[11px]";
  const labelBelowCenterClass =
    "mt-0 text-[10px] font-semibold leading-none text-white/95 [text-shadow:0_1px_2px_rgba(2,6,23,0.7)] sm:text-[11px]";

  return (
    <form
      onSubmit={submit}
      className={cn(
        "box-border w-full min-w-0 max-w-full overflow-x-clip rounded-2xl border border-white/30 bg-[#0b1f4b]/20 px-2.5 py-1.5 text-white shadow-xl backdrop-blur-[2px] transition-[box-shadow,border-color] sm:px-3 sm:py-1.5",
        searchAttention &&
          "border-emerald-300 shadow-[0_0_0_3px_rgba(52,211,153,0.55),0_8px_28px_rgba(15,23,42,0.35)] animate-[home-search-pulse_1.1s_ease-in-out_3]",
      )}
    >
      <div
        role="tablist"
        aria-label={`${dictionary.home.searchModeCars} / ${dictionary.home.searchModeTours}`}
        className="mb-3.5 flex w-full items-center justify-center gap-3 sm:mb-4 sm:gap-4"
      >
        <button
          type="button"
          role="tab"
          aria-selected={searchMode === "cars"}
          onClick={() => setSearchMode("cars")}
          className={cn(
            "box-border min-h-10 w-[45%] max-w-[45%] min-w-0 shrink-0 truncate rounded-lg border border-white px-2.5 py-2.5 text-xs font-extrabold tracking-wide transition sm:min-h-11 sm:px-3 sm:py-2.5 sm:text-[13px]",
            searchMode === "cars"
              ? "bg-[#15803d] text-white shadow-sm"
              : "bg-[#0b1f4b]/45 text-white/95 hover:bg-[#0b1f4b]/60",
          )}
        >
          {dictionary.home.searchModeCars}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={searchMode === "tours"}
          onClick={() => setSearchMode("tours")}
          className={cn(
            "box-border min-h-10 w-[45%] max-w-[45%] min-w-0 shrink-0 truncate rounded-lg border border-white px-2.5 py-2.5 text-xs font-extrabold tracking-wide transition sm:min-h-11 sm:px-3 sm:py-2.5 sm:text-[13px]",
            searchMode === "tours"
              ? "bg-[#15803d] text-white shadow-sm"
              : "bg-[#0b1f4b]/45 text-white/95 hover:bg-[#0b1f4b]/60",
          )}
        >
          {dictionary.home.searchModeTours}
        </button>
      </div>

      {searchMode === "cars" && categoryHint ? (
        <p
          role="status"
          className={cn(
            "mb-1.5 rounded-lg border border-emerald-300/80 bg-emerald-500/20 px-2.5 py-1.5 text-center text-[11px] font-semibold leading-snug text-white [text-shadow:0_1px_2px_rgba(2,6,23,0.65)] sm:text-xs",
            searchAttention && "animate-[home-search-pulse_1.1s_ease-in-out_3]",
          )}
        >
          {categoryHint}
        </p>
      ) : null}

      {searchMode === "tours" ? (
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] sm:items-end sm:gap-2">
          <label className="block min-w-0">
            <span className={labelClass}>{dictionary.home.tourDestination}</span>
            <FieldShell icon={<MapPin className="h-3.5 w-3.5" />}>
              <LocationPicker
                options={locationChoices}
                value={tourDestination}
                onChange={setTourDestination}
                placeholder={dictionary.home.selectPickup}
                ariaLabel={dictionary.home.tourDestination}
                airportsGroup={useLocationGroups ? dictionary.home.airportsGroup : undefined}
                citiesGroup={useLocationGroups ? dictionary.home.citiesGroup : undefined}
              />
            </FieldShell>
          </label>
          <label className="block min-w-0">
            <span className={labelClass}>{dictionary.home.tourDate}</span>
            <DateTimeField
              dateLabel={formatRangeDay(pickupDate, locale)}
              timeLabel={`${dictionary.home.tourDate} — ${pickupTime}`}
              time={pickupTime}
              onOpenCalendar={() => setCalendarField("pickup")}
              isTimeDisabled={(value) => !isPickupSlotAllowed(pickupDate, value)}
              onTimeChange={(value) => {
                if (!isPickupSlotAllowed(pickupDate, value)) return;
                setPickupTime(value);
              }}
            />
          </label>
          <button type="submit" className={`${ctaButtonClass} sm:min-w-[8.5rem]`}>
            {dictionary.home.tourSearchCta}
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div
              className={cn(
                "grid min-w-0 gap-1.5",
                differentDropoff ? "sm:grid-cols-2 sm:gap-2" : "grid-cols-1",
              )}
            >
              <div className="min-w-0">
                <FieldShell tone="light" icon={<PlaneTakeoff className="h-3.5 w-3.5" />}>
                  <LocationPicker
                    tone="light"
                    options={locationChoices}
                    value={pickup}
                    onChange={setPickup}
                    placeholder={dictionary.home.selectPickup}
                    ariaLabel={dictionary.home.pickupLocation}
                    required
                    airportsGroup={useLocationGroups ? dictionary.home.airportsGroup : undefined}
                    citiesGroup={useLocationGroups ? dictionary.home.citiesGroup : undefined}
                  />
                </FieldShell>
              </div>
              {differentDropoff ? (
                <div className="min-w-0">
                  <FieldShell tone="light" icon={<MapPin className="h-3.5 w-3.5" />}>
                    <LocationPicker
                      tone="light"
                      options={dropoffChoices}
                      value={dropoff === SAME_AS_PICKUP ? "" : dropoff}
                      onChange={setDropoff}
                      placeholder={dictionary.home.selectPickup}
                      ariaLabel={dictionary.home.dropoffLocation}
                      required
                      airportsGroup={useLocationGroups ? dictionary.home.airportsGroup : undefined}
                      citiesGroup={useLocationGroups ? dictionary.home.citiesGroup : undefined}
                    />
                  </FieldShell>
                </div>
              ) : null}
            </div>

            <div className="grid min-h-7 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-1 gap-y-0.5 pe-0.5 ps-0.5">
              <span className={cn(labelBelowCenterClass, "min-w-0 truncate justify-self-start")}>
                {dictionary.home.pickupLocation}
              </span>
              <label className="flex max-w-full cursor-pointer items-center justify-center gap-1.5 justify-self-center px-0.5">
                <input
                  type="checkbox"
                  checked={differentDropoff}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setDifferentDropoff(on);
                    if (!on) {
                      setDropoff(SAME_AS_PICKUP);
                      setDropoffAddress("");
                    } else if (dropoff === SAME_AS_PICKUP) {
                      setDropoff("");
                    }
                  }}
                  className="h-4 w-4 shrink-0 rounded border-white/50 bg-white/80 text-[#15803d] accent-[#15803d]"
                />
                <span className="max-w-[9.5rem] truncate text-[11px] font-semibold text-white [text-shadow:0_1px_2px_rgba(2,6,23,0.7)] sm:max-w-none sm:text-xs">
                  {dictionary.home.differentDropoff}
                </span>
              </label>
              <span
                className={cn(
                  labelBelowCenterClass,
                  "min-w-0 truncate justify-self-end text-right",
                  !differentDropoff && "invisible",
                )}
                aria-hidden={!differentDropoff}
              >
                {dictionary.home.dropoffLocation}
              </span>
            </div>

            {pickupIsCity ? (
              <label className="block min-w-0">
                <FieldShell icon={<MapPin className="h-3.5 w-3.5" />}>
                  <input
                    type="text"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder={dictionary.home.cityAddressHint}
                    aria-label={dictionary.home.pickupAddress}
                    className={fieldClass}
                  />
                </FieldShell>
                <span className={labelBelowClass}>{dictionary.home.pickupAddress}</span>
              </label>
            ) : null}

            {differentDropoff && dropoffIsCity ? (
              <label className="block min-w-0">
                <FieldShell icon={<MapPin className="h-3.5 w-3.5" />}>
                  <input
                    type="text"
                    value={dropoffAddress}
                    onChange={(e) => setDropoffAddress(e.target.value)}
                    placeholder={dictionary.home.cityAddressHint}
                    aria-label={dictionary.home.dropoffAddress}
                    className={fieldClass}
                  />
                </FieldShell>
                <span className={labelBelowClass}>{dictionary.home.dropoffAddress}</span>
              </label>
            ) : null}

            <div className="grid min-w-0 grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2">
              <label className="block min-w-0">
                <DateTimeField
                  dateLabel={formatRangeDay(pickupDate, locale)}
                  timeLabel={`${dictionary.home.pickupDateShort} — ${pickupTime}`}
                  time={pickupTime}
                  onOpenCalendar={() => setCalendarField("pickup")}
                  isTimeDisabled={(value) => !isPickupSlotAllowed(pickupDate, value)}
                  onTimeChange={(value) => {
                    if (!isPickupSlotAllowed(pickupDate, value)) return;
                    setPickupTime(value);
                  }}
                />
                <span className={labelBelowClass}>{dictionary.home.pickupDateShort}</span>
              </label>
              <label className="block min-w-0">
                <DateTimeField
                  dateLabel={formatRangeDay(dropoffDate, locale)}
                  timeLabel={`${dictionary.home.dropoffDateShort} — ${dropoffTime}`}
                  time={dropoffTime}
                  onOpenCalendar={() => setCalendarField("dropoff")}
                  isTimeDisabled={(value) => dropoffDate === pickupDate && value <= pickupTime}
                  onTimeChange={setDropoffTime}
                />
                <span className={labelBelowClass}>{dictionary.home.dropoffDateShort}</span>
              </label>
            </div>
          </div>

          <div className="mt-1.5 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
            <button
              type="submit"
              onPointerEnter={prefetchSearch}
              onFocus={prefetchSearch}
              onTouchStart={prefetchSearch}
              className={`${ctaButtonClass} ${showIndividualBooking ? "sm:flex-1" : "sm:max-w-[50%]"}`}
            >
              {dictionary.home.searchCta}
            </button>
            {showIndividualBooking ? (
              <button
                type="button"
                {...preloadProps(loadCustomBookingStartModal)}
                onClick={() => {
                  setCustomBookingMounted(true);
                  setCustomBookingOpen(true);
                }}
                className={`${ctaButtonClass} sm:flex-1`}
              >
                {dictionary.home.customCta}
              </button>
            ) : null}
          </div>
        </>
      )}

      {calendarField ? (
        <SearchDateRangePicker
          initialField={calendarField}
          pickupDate={pickupDate}
          dropoffDate={dropoffDate}
          minDate={minPickupDate || earliestPickupIsoDate()}
          locale={locale}
          pickupLabel={searchMode === "tours" ? dictionary.home.tourDate : dictionary.home.pickupDateShort}
          dropoffLabel={dictionary.home.dropoffDateShort}
          closeLabel={dictionary.common.closeMenu}
          onClose={() => setCalendarField(null)}
          onApply={(range) => {
            const slot = clampPickupSelection(range.pickupDate, pickupTime, TIME_OPTIONS);
            setPickupDate(slot.date);
            setPickupTime(slot.time);
            setDropoffDate(clampDateToMin(range.dropoffDate, slot.date));
            setCalendarField(null);
          }}
        />
      ) : null}
      {customBookingChannels && customBookingMounted ? (
        <CustomBookingStartModal
          open={customBookingOpen}
          onClose={() => setCustomBookingOpen(false)}
          channels={customBookingChannels}
        />
      ) : null}
    </form>
  );
}
