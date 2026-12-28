import { NextResponse } from "next/server";
import { z } from "zod";
import {
  PaypalApiError,
  PaypalConfigError,
  createPaypalCheckoutOrder,
} from "@/lib/payments/paypal-client";
import { paypalCredentialsConfigured } from "@/lib/payments/paypal-config";
import { getBogSiteUrl } from "@/lib/payments/bog-config";
import { roundMoney } from "@/lib/cars/reserve-pricing";
import { isTourBookingAwaitingPayment } from "@/lib/tours/tour-booking-visibility";
import {
  attachTourPaymentOrder,
  getTourBookingForPayment,
} from "@/lib/server/tour-booking-payment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  bookingId: z.string().trim().min(1).max(80),
});

export async function POST(req: Request) {
  if (!paypalCredentialsConfigured()) {
    return NextResponse.json({ error: "PayPal payments are not configured." }, { status: 503 });
  }
  const siteUrl = getBogSiteUrl();
  if (!siteUrl || !/^https:\/\//i.test(siteUrl)) {
    return NextResponse.json(
      { error: "SITE_URL must be a public https origin for PayPal return URLs." },
      { status: 503 },
    );
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "bookingId is required." }, { status: 400 });
  }
  const booking = await getTourBookingForPayment(parsed.data.bookingId);
  if (!booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  if (!isTourBookingAwaitingPayment(booking.paymentStatus)) {
    return NextResponse.json({ error: "This booking is already paid." }, { status: 409 });
  }
  const amount = roundMoney(Math.max(0, booking.onlineEur));
  if (!(amount > 0)) {
    return NextResponse.json({ error: "Nothing to charge for this booking." }, { status: 400 });
  }
  const q = new URLSearchParams({ bookingId: booking.id, ref: booking.reference });
  try {
    const order = await createPaypalCheckoutOrder({
      intent: "AUTHORIZE",
      amount: amount.toFixed(2),
      currency: "EUR",
      description: `Tour booking ${booking.reference}`.slice(0, 127),
      customId: booking.id,
      returnUrl: `${siteUrl}/tours/payment/paypal/return?${q.toString()}`,
      cancelUrl: `${siteUrl}/tours/payment/fail?${q.toString()}`,
    });
    if (!order.approveUrl) {
      return NextResponse.json({ error: "PayPal did not return an approval URL." }, { status: 502 });
    }
    await attachTourPaymentOrder(booking.id, order.id);
    return NextResponse.json(
      { order_id: order.id, redirect_url: order.approveUrl, bookingId: booking.id },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof PaypalConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof PaypalApiError) {
      return NextResponse.json({ error: err.message || "PayPal rejected the payment order." }, { status: 502 });
    }
    return NextResponse.json({ error: "PayPal could not create the order" }, { status: 502 });
  }
}
