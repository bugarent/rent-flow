"use client";

import { Globe2, Handshake, ReceiptText, Zap } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";

const ICONS = [Globe2, ReceiptText, Handshake, Zap] as const;

/** Four short trust points right under the hero: coverage, clear terms, partners, instant booking. */
export function HomeValueStrip() {
  const { locale } = usePreferences();
  const copy = homeMarketplaceCopy(locale);
  return (
    <section aria-label="RentAirportCars" className="border-b border-slate-200 bg-white px-3 py-5 sm:px-4 sm:py-6">
      <ul className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        {copy.valueItems.map((item, index) => {
          const Icon = ICONS[index % ICONS.length];
          return (
            <li key={item.title} className="flex min-w-0 items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1d6fe8]/10 text-[#1d6fe8]">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-[#0b1f4b] sm:text-base">{item.title}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-600">{item.body}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
