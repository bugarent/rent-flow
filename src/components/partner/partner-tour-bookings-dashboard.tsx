"use client";

import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { TourBookingsBoard } from "@/components/tours/tour-bookings-board";
import type { TourBookingView } from "@/lib/tours/tour-booking-view";

export function PartnerTourBookingsDashboard({ initial }: { initial: TourBookingView[] }) {
  const { locale } = usePartnerLocale();
  return (
    <div className="p-3 sm:p-6">
      <TourBookingsBoard initial={initial} role="partner" locale={locale} />
    </div>
  );
}
