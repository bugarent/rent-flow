"use client";

import type { ReactNode } from "react";
import { ArrowLeft, Car, ChevronRight, CreditCard } from "lucide-react";
import { cn } from "@/lib/utils";
import { guestTabsCopy } from "../guest-tabs-copy";

export type GuestBookingTab = "details" | "payment";

export function GuestBookingTabs({
  locale,
  tab,
  onChange,
  hasChanges,
}: {
  locale: string;
  tab: GuestBookingTab;
  onChange: (tab: GuestBookingTab) => void;
  hasChanges: boolean;
}) {
  const c = guestTabsCopy(locale);
  const items = [
    { id: "details" as const, label: c.details, Icon: Car },
    { id: "payment" as const, label: c.payment, Icon: CreditCard },
  ];
  return (
    <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-2 sm:px-5">
      <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
        {items.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              data-guest-tab={id}
              onClick={() => onChange(id)}
              className={cn(
                "relative inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-bold leading-tight transition",
                active ? "bg-[#0b1f4b] text-white shadow-sm" : "text-[#0b1f4b] hover:bg-white",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{label}</span>
              {id === "payment" && hasChanges && !active ? (
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GuestPaymentShortcut({
  locale,
  totalLabel,
  total,
  hasChanges,
  onOpen,
}: {
  locale: string;
  totalLabel: string;
  total: number;
  hasChanges: boolean;
  onOpen: () => void;
}) {
  const c = guestTabsCopy(locale);
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5">
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold uppercase text-slate-500">{totalLabel}</p>
        <p className="text-lg font-black tabular-nums text-[#0b1f4b]">€{total.toFixed(2)}</p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        data-guest-payment-shortcut=""
        className={cn(
          "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-bold leading-tight text-white",
          hasChanges ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#1d6fe8] hover:bg-[#1557c0]",
        )}
      >
        <span className="min-w-0 break-words">{hasChanges ? c.reviewChanges : c.openPayment}</span>
        <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden />
      </button>
    </div>
  );
}

export function GuestPaymentPane({
  locale,
  error,
  onBack,
  children,
}: {
  locale: string;
  error: string;
  onBack: () => void;
  children: ReactNode;
}) {
  const c = guestTabsCopy(locale);
  return (
    <div role="tabpanel" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-lg font-extrabold text-[#0b1f4b]">
        <CreditCard className="h-5 w-5 shrink-0" aria-hidden />
        {c.payment}
      </h3>
      {error ? <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p> : null}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">{children}</div>
      <p className="text-sm text-slate-600">{c.paymentHint}</p>
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-[#0b1f4b] hover:bg-slate-50"
      >
        <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden />
        {c.backToDetails}
      </button>
    </div>
  );
}
