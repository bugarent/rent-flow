import type { FxRates } from "@/lib/fx";
import { isCurrency, type Currency } from "@/lib/i18n/config";
import { convertFromEur, roundMoney } from "@/lib/utils";

/** The amount a partner typed and the currency it was typed in. */
export type EnteredMoney = { amount: number; currency: Currency };

/** Stored price key → what the partner typed for it. */
export type EnteredMoneyMap = Record<string, EnteredMoney>;

export const MAX_ENTERED_MONEY = 2000;

/** Where a stored amount lives: EUR prices, or the off-hours fee in its own currency. */
export type EnteredMoneyStore = Currency | `off-${Currency}`;

export function enteredMoneyKey(stored: number, storedCurrency: EnteredMoneyStore = "EUR") {
  const cents = Math.round(roundMoney(stored) * 100);
  // Prefixed so object key order stays insertion order.
  return `${storedCurrency}:${cents}`;
}

export function parseEnteredMoney(raw: unknown): EnteredMoney | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as { amount?: unknown; currency?: unknown };
  const amount = Number(row.amount);
  const currency = String(row.currency || "");
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000 || !isCurrency(currency)) return null;
  return { amount: roundMoney(amount), currency };
}

/** The typed daily rate stored on a car listing, when it still matches the stored EUR rate. */
export function carDailyEnteredMoney(
  details: Record<string, unknown> | null | undefined,
  dailyRateEur: number,
): EnteredMoney | null {
  if (!details || !(dailyRateEur > 0)) return null;
  const key = enteredMoneyKey(dailyRateEur);
  const tiers = Array.isArray(details.pricingTiers) ? (details.pricingTiers as Array<Record<string, unknown>>) : [];
  for (const tier of tiers) {
    const eur = Number(tier?.priceEur);
    if (eur > 0 && enteredMoneyKey(eur) === key) {
      const entry = parseEnteredMoney({ amount: tier.enteredAmount, currency: tier.enteredCurrency });
      if (entry) return entry;
    }
  }
  const tourEur = Number(details.tourPricePerPersonEur);
  if (tourEur > 0 && enteredMoneyKey(tourEur) === key) {
    return parseEnteredMoney({ amount: details.tourPricePerPerson, currency: details.tourPriceCurrency });
  }
  return null;
}

export function parseEnteredMoneyMap(raw: unknown): EnteredMoneyMap {
  const out: EnteredMoneyMap = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^(off-)?[A-Z]{3}:\d{1,12}$/.test(key)) continue;
    const entry = parseEnteredMoney(value);
    if (entry) out[key] = entry;
  }
  return out;
}

/** Exact typed amount in its own currency; any other currency is converted from that amount. */
export function enteredMoneyIn(entry: EnteredMoney, currency: Currency, rates: FxRates): number {
  if (entry.currency === currency) return entry.amount;
  const perEur = entry.currency === "EUR" ? 1 : convertFromEur(1, entry.currency, rates);
  const eur = perEur > 0 ? entry.amount / perEur : entry.amount;
  return roundMoney(convertFromEur(eur, currency, rates));
}

/** Browser-side copy for form helpers that run outside React. Never filled on the server. */
let clientMap: EnteredMoneyMap = {};
let clientSave: ((key: string, entry: EnteredMoney) => void) | null = null;

export function setClientEnteredMoney(map: EnteredMoneyMap, save: ((key: string, entry: EnteredMoney) => void) | null) {
  if (typeof window === "undefined") return;
  clientMap = map;
  clientSave = save;
}

export function clientEnteredMoney(stored: number, storedCurrency: EnteredMoneyStore = "EUR"): EnteredMoney | null {
  if (typeof window === "undefined" || !(stored > 0)) return null;
  return clientMap[enteredMoneyKey(stored, storedCurrency)] ?? null;
}

export function rememberEnteredMoney(
  stored: number,
  amount: number,
  currency: Currency,
  storedCurrency: EnteredMoneyStore = "EUR",
) {
  if (typeof window === "undefined" || !clientSave || !(stored > 0)) return;
  const entry = parseEnteredMoney({ amount, currency });
  if (!entry) return;
  const key = enteredMoneyKey(stored, storedCurrency);
  const prev = clientMap[key];
  if (prev && prev.amount === entry.amount && prev.currency === entry.currency) return;
  clientMap = { ...clientMap, [key]: entry };
  clientSave(key, entry);
}
