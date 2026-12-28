"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { PartnerTourOfferOffDialog } from "@/components/partner/partner-tour-offer-off-dialog";
import { useTourOfferSeed } from "@/components/partner/tour-offer-seed-context";
import type { TourOfferState } from "@/lib/partners/tour-offer-state";
import { cn } from "@/lib/utils";

/** Latest state for a rendered seed, so a cached back-navigation does not show an old value. */
const latestBySeed = new WeakMap<TourOfferState>();

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      on: "ტურის შეთავაზება ჩართულია",
      off: "ტურის შეთავაზება გამორთულია",
      pending: "მოდერაციაზე",
      rejected: "უარყოფილია — ჩართეთ თავიდან",
    };
  }
  if (locale === "ru") {
    return {
      on: "Предложение туров включено",
      off: "Предложение туров выключено",
      pending: "на модерации",
      rejected: "отклонено — включите снова",
    };
  }
  return {
    on: "Tour offer is on",
    off: "Tour offer is off",
    pending: "in moderation",
    rejected: "rejected — turn on again",
  };
}

/** On/off control left of Clone cabinet. On sends the tours cabinet to admin moderation. */
export function PartnerTourOfferToggle({ className }: { className?: string }) {
  const { locale } = usePartnerLocale();
  const t = copyFor(locale);
  const seed = useTourOfferSeed();
  const [state, setState] = useState<TourOfferState | null>(() =>
    seed ? (latestBySeed.get(seed) ?? seed) : null,
  );
  const [busy, setBusy] = useState(false);
  const [confirmingOff, setConfirmingOff] = useState(false);
  const closeConfirm = useCallback(() => setConfirmingOff(false), []);
  const requestRef = useRef(0);

  const apply = useCallback(
    (next: TourOfferState) => {
      if (seed) latestBySeed.set(seed, next);
      setState(next);
    },
    [seed],
  );

  const reload = useCallback(() => {
    const request = ++requestRef.current;
    fetch("/api/partners/tour-cabinet", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || request !== requestRef.current) return;
        apply({
          canRequest: Boolean(data.canRequest),
          status: typeof data.status === "string" ? data.status : null,
          enabled: Boolean(data.enabled),
          live: Boolean(data.live),
        });
      })
      .catch(() => {
        /* keep last */
      });
  }, [apply]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!state?.canRequest) return null;

  const pending = state.status === "PENDING";
  const on = pending || state.live;
  const label = on ? t.on : t.off;
  const title = pending
    ? `${label} — ${t.pending}`
    : state.status === "REJECTED"
      ? `${label} — ${t.rejected}`
      : label;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    requestRef.current += 1;
    try {
      const res = await fetch("/api/partners/tour-cabinet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !on }),
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && typeof data.live === "boolean") {
          apply({
            canRequest: true,
            status: typeof data.status === "string" ? data.status : null,
            enabled: Boolean(data.enabled),
            live: data.live,
          });
        } else {
          reload();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {confirmingOff ? (
        <PartnerTourOfferOffDialog
          locale={locale}
          onCancel={closeConfirm}
          onConfirm={() => {
            setConfirmingOff(false);
            void toggle();
          }}
        />
      ) : null}
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        title={title}
        disabled={busy}
        onClick={() => (on ? setConfirmingOff(true) : void toggle())}
        className={cn(
          "inline-flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs leading-tight font-extrabold shadow-sm disabled:opacity-60 sm:min-h-9 sm:flex-none sm:shrink-0 sm:text-[11px] sm:whitespace-nowrap",
          pending
            ? "bg-[#eab308] text-[#713f12] hover:bg-[#ca8a04]"
            : on
              ? "bg-[#28a745] text-white hover:bg-[#23923d]"
              : "bg-[#dc2626] text-white hover:bg-[#b91c1c]",
          className,
        )}
      >
        <span
          aria-hidden
          className={cn(
            "relative h-4 w-7 shrink-0 rounded-full transition-colors",
            on ? "bg-white/35" : "bg-black/25",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-[inset-inline-start]",
              on ? "start-3.5" : "start-0.5",
            )}
          />
        </span>
        <span className="min-w-0 text-center break-words">{label}</span>
        {pending ? <span className="hidden md:inline font-bold">· {t.pending}</span> : null}
      </button>
    </>
  );
}
