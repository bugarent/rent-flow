"use client";

import { tourUi } from "@/lib/tours/tour-ui";
import {
  eurToPartnerAmount,
  markTypedPartnerAmount,
  rebasePartnerAmount,
  type PartnerDisplayCurrency,
} from "@/lib/partners/pricing-currency";
import { isPartnerPricingCurrency, type PartnerPricingCurrency } from "@/lib/partners/company-settings";
import { TOUR_PEOPLE_MAX, readTourCount } from "@/lib/tours/tour-story";
import { cn } from "@/lib/utils";
import type { FxRates } from "@/lib/fx";

const fieldClass =
  "w-full min-h-11 rounded-md border border-[#c5ced8] bg-white px-2.5 py-2 text-base text-[#1f2937] outline-none transition placeholder:text-[#9aa3af] focus:border-[#5b4a8a] focus:ring-1 focus:ring-[#5b4a8a]/20 sm:min-h-10 sm:py-1.5 sm:text-sm";

export function readTourPricingCurrency(value: unknown): PartnerPricingCurrency | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase();
  return isPartnerPricingCurrency(upper) ? upper : null;
}

/** Amount to show in the partner's working currency. Keeps the typed figure when the currency matches. */
export function tourPersonPriceDraft(
  details: Record<string, unknown> | null,
  currency: PartnerDisplayCurrency,
  rates: FxRates,
): string {
  if (!details) return "";
  const entered = details.tourPricePerPerson;
  const enteredCurrency = readTourPricingCurrency(details.tourPriceCurrency);
  const typed = entered != null ? Number(String(entered).trim().replace(",", ".")) : Number.NaN;
  if (enteredCurrency && Number.isFinite(typed) && typed > 0) {
    markTypedPartnerAmount(typed, enteredCurrency);
    return enteredCurrency === currency
      ? String(entered)
      : rebasePartnerAmount(typed, enteredCurrency, currency, rates);
  }
  if (entered != null && String(entered).trim() !== "" && enteredCurrency === currency) {
    return String(entered);
  }
  const eur = Number(details.tourPricePerPersonEur);
  if (Number.isFinite(eur) && eur > 0) return eurToPartnerAmount(eur, currency, rates);
  return "";
}

export function TourGroupPriceSection({
  locale,
  groupSize,
  minPeople,
  price,
  currencySymbol,
  onGroupSizeChange,
  onMinPeopleChange,
  onPriceChange,
  groupInvalid,
  minInvalid,
  priceInvalid,
}: {
  locale: string;
  groupSize: string;
  minPeople: string;
  price: string;
  currencySymbol: string;
  onGroupSizeChange: (value: string) => void;
  onMinPeopleChange: (value: string) => void;
  onPriceChange: (value: string) => void;
  groupInvalid?: boolean;
  minInvalid?: boolean;
  priceInvalid?: boolean;
}) {
  const groupLabel = tourUi(locale, "People on the tour", "ტურში მონაწილე ადამიანები", "Участники тура");
  const minLabel = tourUi(
    locale,
    "Minimum number of people",
    "მინიმალური ადამიანების რაოდენობა",
    "Минимальное число людей",
  );
  const priceLabel = tourUi(locale, "Price per person", "ფასი ერთ ადამიანზე", "Цена за человека");
  const currencyHint = tourUi(
    locale,
    "This price uses the currency selected on your personal page.",
    "ფასი იწერება იმ ვალუტაში, რომელიც პირად გვერდზე გაქვთ არჩეული.",
    "Цена записывается в валюте, выбранной на личной странице.",
  );

  const writeCount = (value: string, apply: (next: string) => void) => {
    const digits = value.replace(/\D/g, "").slice(0, 3);
    if (!digits) {
      apply("");
      return;
    }
    const n = Number(digits);
    apply(String(n > TOUR_PEOPLE_MAX ? TOUR_PEOPLE_MAX : n));
  };

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CountField
          label={groupLabel}
          value={groupSize}
          invalid={groupInvalid}
          onChange={(value) => writeCount(value, onGroupSizeChange)}
        />
        <CountField
          label={minLabel}
          value={minPeople}
          invalid={minInvalid}
          onChange={(value) => writeCount(value, onMinPeopleChange)}
        />
      </div>
      <label className="mt-3 block w-full min-w-0 sm:max-w-xs">
        <span className="mb-0.5 block text-[11px] font-semibold leading-tight text-[#3a4553]">
          {priceLabel}
          <span className="text-[#e11d48]"> *</span>
        </span>
        <span className="relative block">
          <input
            className={cn(fieldClass, "pe-10", priceInvalid && "border-red-500 ring-2 ring-red-200")}
            value={price}
            onChange={(event) => onPriceChange(event.target.value)}
            inputMode="decimal"
            placeholder="0"
            autoComplete="off"
            required
          />
          <span className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500">
            {currencySymbol}
          </span>
        </span>
        <span className="mt-1 block text-xs leading-snug text-slate-500">{currencyHint}</span>
      </label>
    </div>
  );
}

function CountField({
  label,
  value,
  invalid,
  onChange,
}: {
  label: string;
  value: string;
  invalid?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-0.5 block text-[11px] font-semibold leading-tight text-[#3a4553]">
        {label}
        <span className="text-[#e11d48]"> *</span>
      </span>
      <input
        className={cn(fieldClass, invalid && "border-red-500 ring-2 ring-red-200")}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="numeric"
        placeholder="0"
        autoComplete="off"
        required
      />
    </label>
  );
}

export function tourCountsAreValid(groupSize: string, minPeople: string) {
  const group = readTourCount(groupSize);
  const min = readTourCount(minPeople);
  return { group, min, minTooHigh: Boolean(group && min && min > group) };
}
