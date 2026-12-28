"use client";

import { useState } from "react";
import Link from "next/link";
import { usePreferences } from "@/components/providers/preferences-context";
import type { BookingInfoData } from "@/components/bookings/booking-info-modal";
import { BookingInfoModal } from "@/components/layout/lazy-modals";
import { requestOpenManageBooking } from "@/components/layout/open-manage-booking";
import { paymentSuccessCopy } from "@/lib/i18n/payment-success-copy";
import { uiText } from "@/lib/i18n/ui-text";

type CatalogExtra = {
  id: string;
  label: string;
  priceEurPerDay: number;
  locked?: boolean;
  maxPeriodEur?: number | null;
};

const primary =
  "inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#1d6fe8] px-5 text-sm font-extrabold text-white hover:bg-[#1557c0] sm:w-auto";
const secondary =
  "inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:w-auto";

export function GuestBookingLinkView({
  booking: initial,
  catalogExtras,
}: {
  booking: BookingInfoData | null;
  catalogExtras: CatalogExtra[];
}) {
  const { dictionary, locale } = usePreferences();
  const [booking, setBooking] = useState(initial);
  const [open, setOpen] = useState(true);
  const copy = paymentSuccessCopy(locale);

  return (
    <main className="min-h-[70vh] bg-[#eef2f6] px-3 py-10 sm:px-4">
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm sm:p-8">
        <h1 className="text-xl font-extrabold text-[#0b1f4b] sm:text-2xl">{dictionary.manageBooking.title}</h1>
        {booking ? (
          <>
            <p className="mt-3 break-all font-mono text-lg font-black text-[#0b1f4b]">{booking.reference}</p>
            <p className="mt-1 break-words text-sm text-slate-600">
              {`${booking.car.make} ${booking.car.model}`.trim()}
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
              <button type="button" className={primary} onClick={() => setOpen(true)}>
                {uiText(locale, "View booking", "ჯავშნის ნახვა", "Посмотреть бронирование")}
              </button>
              <Link href="/" className={secondary}>
                {copy.home}
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{dictionary.auth.bookingsNotFound}</p>
            <p className="mt-4 rounded-xl bg-sky-100 px-4 py-3 text-sm leading-relaxed text-sky-950">
              {dictionary.auth.retentionNotice}
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
              <button type="button" className={primary} onClick={requestOpenManageBooking}>
                {dictionary.manageBooking.findCta}
              </button>
              <Link href="/contact" className={secondary}>
                {copy.support}
              </Link>
            </div>
          </>
        )}
      </div>
      {booking ? (
        <BookingInfoModal
          open={open}
          booking={booking}
          locale={locale}
          role="guest"
          catalogExtras={catalogExtras}
          onClose={() => setOpen(false)}
          onSaved={(next) => {
            if (next) setBooking((current) => (current ? { ...current, ...next } : next));
          }}
        />
      ) : null}
    </main>
  );
}
