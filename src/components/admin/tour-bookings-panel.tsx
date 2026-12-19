"use client";

import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { TourBookingsBoard } from "@/components/tours/tour-bookings-board";
import { uiText } from "@/lib/i18n/ui-text";
import type { TourBookingView } from "@/lib/tours/tour-booking-view";

export function TourBookingsPanel({
  initial,
  embedded = false,
}: {
  initial: TourBookingView[];
  embedded?: boolean;
}) {
  const { locale } = useAdminLocale();
  return (
    <div className={embedded ? "w-full space-y-4" : "mx-auto w-full max-w-[1400px] space-y-4 px-3 py-4 sm:px-4"}>
      <div>
        {embedded ? (
          <h2 className="text-xl font-extrabold text-[#0b1f4b]">
            {uiText(locale, "Tour bookings", "ტურების ჯავშნები", "Брони туров")}
          </h2>
        ) : (
          <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
            {uiText(locale, "Tour bookings", "ტურების ჯავშნები", "Брони туров")}
          </h1>
        )}
        <p className="mt-1 text-sm text-slate-600">
          {uiText(
            locale,
            "New bookings stay highlighted until they are opened.",
            "ახალი ჯავშანი გაყვითლებული რჩება სანამ არ გაიხსნება.",
            "Новые брони подсвечены, пока их не откроют.",
          )}
        </p>
      </div>
      <TourBookingsBoard initial={initial} role="admin" locale={locale} />
    </div>
  );
}
