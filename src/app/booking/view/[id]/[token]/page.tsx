import type { Metadata } from "next";
import { GuestBookingLinkView } from "@/components/bookings/guest-booking-link-view";
import type { BookingInfoData } from "@/components/bookings/booking-info-modal";
import { loadGuestBookingFromLink } from "@/lib/server/guest-booking-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ id: string; token: string }> };

export default async function GuestBookingLinkPage({ params }: Props) {
  const { id, token } = await params;
  const booking = await loadGuestBookingFromLink(id, token).catch((error) => {
    console.warn("[booking/view]", error);
    return null;
  });
  const data = booking ? (JSON.parse(JSON.stringify(booking)) as BookingInfoData) : null;
  return <GuestBookingLinkView booking={data} catalogExtras={booking?.catalogExtras || []} />;
}
