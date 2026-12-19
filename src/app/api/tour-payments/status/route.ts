import { NextResponse } from "next/server";
import { getTourBookingForPayment } from "@/lib/server/tour-booking-payment";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const bookingId = new URL(req.url).searchParams.get("bookingId")?.trim() || "";
  if (!bookingId) return NextResponse.json({ error: "bookingId is required" }, { status: 400 });
  const booking = await getTourBookingForPayment(bookingId);
  if (!booking) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  return NextResponse.json(
    {
      reference: booking.reference,
      paymentStatus: booking.paymentStatus,
      onlineEur: booking.onlineEur,
      cashDueEur: booking.cashDueEur,
      totalEur: booking.totalEur,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
