"use client";

import { useEffect, useRef, useState } from "react";
import { usePartnerMoneyOptional } from "@/components/providers/partner-money-context";
import type { FxRates } from "@/lib/fx";
import type { PartnerPricingCurrency } from "@/lib/partners/company-settings";
import {
  formatPartnerAmount,
  partnerCurrencySymbol,
  rebasePartnerAmount,
  type PartnerDisplayCurrency,
} from "@/lib/partners/pricing-currency";
import {
  clientEnteredMoney,
  enteredMoneyIn,
  enteredMoneyKey,
  rememberEnteredMoney,
  type EnteredMoney,
} from "@/lib/partners/entered-money";
import { cn, roundMoney } from "@/lib/utils";

function storedKey(value: string, storeCurrency: PartnerDisplayCurrency) {
  const n = Number(String(value ?? "").trim());
  return Number.isFinite(n) && n > 0 ? enteredMoneyKey(n, `off-${storeCurrency}`) : "";
}

/** Move a stored off-hours fee to another storage currency, keeping what was typed. */
export function moveOffHoursPrice(
  value: string,
  from: PartnerDisplayCurrency,
  to: PartnerDisplayCurrency,
  rates: FxRates,
): string {
  const n = Number(String(value ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) return rebasePartnerAmount(value, from, to, rates);
  const entry: EnteredMoney = clientEnteredMoney(n, `off-${from}`) ?? { amount: n, currency: from };
  const next = enteredMoneyIn(entry, to, rates);
  rememberEnteredMoney(next, entry.amount, entry.currency, `off-${to}`);
  return formatPartnerAmount(next);
}

/**
 * Off-hours fee is stored in the partner's working currency; it is shown and typed in the
 * header currency and converted back on change.
 */
export function PartnerOffHoursPriceInput({
  value,
  storeCurrency,
  fxRates,
  onChange,
  readOnly,
  className,
}: {
  value: string;
  storeCurrency: PartnerPricingCurrency;
  fxRates: FxRates;
  onChange: (stored: string) => void;
  readOnly?: boolean;
  className?: string;
}) {
  const money = usePartnerMoneyOptional();
  const shownCurrency = money?.pricingCurrency ?? storeCurrency;
  const rates = money?.fxRates ?? fxRates;
  const [draft, setDraft] = useState<{ text: string; currency: string } | null>(null);
  const typed = useRef<{
    stored: number;
    storeCurrency: PartnerDisplayCurrency;
    amount: number;
    currency: PartnerDisplayCurrency;
  } | null>(null);
  const idle = useRef<number | null>(null);
  const commit = () => {
    if (idle.current != null) window.clearTimeout(idle.current);
    idle.current = null;
    const entry = typed.current;
    typed.current = null;
    if (entry) rememberEnteredMoney(entry.stored, entry.amount, entry.currency, `off-${entry.storeCurrency}`);
  };
  useEffect(() => {
    window.addEventListener("pagehide", commit, true);
    return () => {
      window.removeEventListener("pagehide", commit, true);
      commit();
    };
  }, []);

  const key = storedKey(value, storeCurrency);
  const entered = key ? money?.enteredMoney[key] : undefined;
  const shown =
    draft && draft.currency === shownCurrency
      ? draft.text
      : String(value ?? "").trim() === ""
        ? ""
        : entered
          ? formatPartnerAmount(enteredMoneyIn(entered, shownCurrency, rates))
          : rebasePartnerAmount(value, storeCurrency, shownCurrency, rates);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
        {partnerCurrencySymbol(shownCurrency)}
      </span>
      <input
        className={cn("ps-7", className)}
        inputMode="decimal"
        value={shown}
        readOnly={readOnly}
        onChange={(e) => {
          const raw = e.target.value.replace(",", ".");
          setDraft({ text: raw, currency: shownCurrency });
          typed.current = null;
          const blank = raw.trim() === "" || raw === "." || raw === "-";
          const amount = Number(raw);
          if (blank || !Number.isFinite(amount)) {
            onChange(
              blank || shownCurrency === storeCurrency
                ? raw
                : rebasePartnerAmount(raw, shownCurrency, storeCurrency, rates),
            );
            return;
          }
          const stored = enteredMoneyIn({ amount: roundMoney(amount), currency: shownCurrency }, storeCurrency, rates);
          typed.current = { stored, storeCurrency, amount, currency: shownCurrency };
          if (idle.current != null) window.clearTimeout(idle.current);
          idle.current = window.setTimeout(commit, 600);
          onChange(shownCurrency === storeCurrency ? raw : formatPartnerAmount(stored));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
        }}
        onBlur={() => {
          commit();
          setDraft(null);
        }}
      />
    </div>
  );
}

/** Currency code shown next to money labels: header currency when present, else the stored one. */
export function useShownPartnerCurrency(storeCurrency: PartnerPricingCurrency) {
  return usePartnerMoneyOptional()?.pricingCurrency ?? storeCurrency;
}
