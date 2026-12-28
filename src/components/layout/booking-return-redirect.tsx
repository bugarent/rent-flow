"use client";

import { useEffect, useState } from "react";
import { bookingReturnCopy } from "@/lib/i18n/booking-return-copy";

const RETURN_SECONDS = 8;

/** Leaves the booking confirmation after a short pause so the guest can read the booking number. */
export function BookingReturnRedirect({ locale, target }: { locale: string; target: "home" | "tours" }) {
  const t = bookingReturnCopy(locale);
  const href = target === "tours" ? "/tours" : "/";
  const [left, setLeft] = useState(RETURN_SECONDS);
  const [staying, setStaying] = useState(false);

  useEffect(() => {
    if (staying) return;
    if (left <= 0) {
      // Full navigation: checkout may have rewritten the URL with history.replaceState.
      window.location.replace(href);
      return;
    }
    const timer = window.setTimeout(() => setLeft((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left, staying, href]);

  if (staying && target === "home") return null;

  return (
    <div className={`mt-4 flex flex-col gap-2 ${target === "tours" ? "items-start text-start" : "items-center text-center"}`}>
      {target === "tours" ? (
        <a
          href={href}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#1d6fe8] px-5 text-sm font-extrabold text-white hover:bg-[#1557c0] sm:w-auto"
        >
          {t.toursLink}
        </a>
      ) : null}
      {staying ? null : (
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${target === "tours" ? "" : "justify-center"}`}>
          <p className="text-sm font-semibold text-slate-600">{t[target].replace("{n}", String(left))}</p>
          <button
            type="button"
            onClick={() => setStaying(true)}
            className="min-h-10 px-2 text-sm font-bold text-[#1d6fe8] underline underline-offset-2"
          >
            {t.stay}
          </button>
        </div>
      )}
    </div>
  );
}
