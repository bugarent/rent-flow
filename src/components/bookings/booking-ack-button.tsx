"use client";

import { Check } from "lucide-react";
import { bookingAckLabel } from "@/lib/bookings/booking-acknowledgment";
import { cn } from "@/lib/utils";

export function BookingAckButton({
  locale,
  busy,
  onClick,
  wide = false,
}: {
  locale: string;
  busy?: boolean;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      data-booking-ack=""
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-bold leading-tight text-white hover:bg-emerald-700 disabled:opacity-50",
        wide ? "w-full" : "md:min-h-9 md:px-2.5 md:text-xs",
      )}
    >
      <Check className="h-4 w-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{bookingAckLabel(locale)}</span>
    </button>
  );
}
