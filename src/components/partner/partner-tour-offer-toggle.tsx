"use client";

import { useCallback, useEffect, useState } from "react";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { cn } from "@/lib/utils";

type TourOfferState = {
  canRequest: boolean;
  status: string | null;
  enabled: boolean;
  live: boolean;
};

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      label: "ტურის შეთავაზება",
      short: "ტური",
      pending: "მოდერაციაზე",
      rejected: "უარყოფილია — ჩართეთ თავიდან",
      on: "ჩართული",
      off: "გამორთული",
    };
  }
  if (locale === "ru") {
    return {
      label: "Предложение туров",
      short: "Туры",
      pending: "на модерации",
      rejected: "отклонено — включите снова",
      on: "вкл.",
      off: "выкл.",
    };
  }
  return {
    label: "Tour offer",
    short: "Tours",
    pending: "in moderation",
    rejected: "rejected — turn on again",
    on: "on",
    off: "off",
  };
}

/** On/off control left of Clone cabinet. On sends the tours cabinet to admin moderation. */
export function PartnerTourOfferToggle({ className }: { className?: string }) {
  const { locale } = usePartnerLocale();
  const t = copyFor(locale);
  const [state, setState] = useState<TourOfferState | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    fetch("/api/partners/tour-cabinet", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        setState({
          canRequest: Boolean(data.canRequest),
          status: typeof data.status === "string" ? data.status : null,
          enabled: Boolean(data.enabled),
          live: Boolean(data.live),
        });
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!state?.canRequest) return null;

  const pending = state.status === "PENDING";
  const on = pending || state.live;
  const title = pending
    ? `${t.label} — ${t.pending}`
    : state.status === "REJECTED"
      ? `${t.label} — ${t.rejected}`
      : `${t.label} — ${on ? t.on : t.off}`;

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/partners/tour-cabinet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !on }),
        cache: "no-store",
      });
      if (res.ok) reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={t.label}
      title={title}
      disabled={busy}
      onClick={() => void toggle()}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-extrabold whitespace-nowrap shadow-sm disabled:opacity-60",
        pending
          ? "bg-[#eab308] text-[#713f12] hover:bg-[#ca8a04]"
          : on
            ? "bg-[#0b1f4b] text-white hover:bg-[#123066]"
            : "bg-white text-[#0b1f4b] ring-1 ring-[#0b1f4b]/25 hover:bg-slate-50",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative h-4 w-7 rounded-full transition-colors",
          on ? "bg-white/35" : "bg-[#0b1f4b]/20",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-[inset-inline-start]",
            on ? "start-3.5" : "start-0.5",
            !on && "bg-[#0b1f4b]",
          )}
        />
      </span>
      <span className="hidden sm:inline">{t.label}</span>
      <span className="sm:hidden">{t.short}</span>
      {pending ? <span className="hidden md:inline font-bold">· {t.pending}</span> : null}
    </button>
  );
}
