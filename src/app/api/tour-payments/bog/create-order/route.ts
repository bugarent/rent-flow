import { NextResponse } from "next/server";
import { z } from "zod";
import { BogApiError, BogConfigError, createBogEcommerceOrder } from "@/lib/payments/bog-client";
import { bogCredentialsConfigured, getBogCurrency, getBogSiteUrl } from "@/lib/payments/bog-config";
import { convertFromEur, roundMoney } from "@/lib/utils";
import { isTourBookingAwaitingPayment } from "@/lib/tours/tour-booking-visibility";
import {
  attachTourPaymentOrder,
  getTourBookingForPayment,
} from "@/lib/server/tour-booking-payment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  bookingId: z.string().trim().min(1).max(80),
  locale: z.string().trim().max(8).optional(),
});

export async function POST(req: Request) {
  if (!bogCredentialsConfigured()) {
    return NextResponse.json({ error: "Bank of Georgia payments are not configured." }, { status: 503 });
  }
  const siteUrl = getBogSiteUrl();
  if (!siteUrl || !/^https:\/\//i.test(siteUrl)) {
    return NextResponse.json(
      { error: "SITE_URL must be a public https origin for BOG redirects and callbacks." },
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
  const amountEur = roundMoney(Math.max(0, booking.onlineEur));
  if (!(amountEur > 0)) {
    return NextResponse.json({ error: "Nothing to charge for this booking." }, { status: 400 });
  }
  const currency = getBogCurrency();
  let chargeAmount = amountEur;
  if (currency === "GEL" || currency === "USD" || currency === "GBP") {
    try {
      const { ensureDailyFxRates } = await import("@/lib/server/fx-rates-sync");
      const rates = await ensureDailyFxRates();
      chargeAmount = roundMoney(convertFromEur(amountEur, currency, rates));
    } catch {
      if (currency === "GEL") chargeAmount = roundMoney(amountEur * 2.9);
    }
  }
  const q = new URLSearchParams({ bookingId: booking.id, ref: booking.reference });
  try {
    const order = await createBogEcommerceOrder({
      externalOrderId: booking.id,
      totalAmount: chargeAmount,
      currency,
      basket: [
        {
          product_id: booking.id,
          description: `Tour booking ${booking.reference}`.slice(0, 120),
          quantity: 1,
          unit_price: chargeAmount,
        },
      ],
      callbackUrl: `${siteUrl}/api/payments/bog/callback`,
      successRedirectUrl: `${siteUrl}/tours/payment/success?${q.toString()}`,
      failRedirectUrl: `${siteUrl}/tours/payment/fail?${q.toString()}`,
      locale: parsed.data.locale,
      capture: "manual",
    });
    await attachTourPaymentOrder(booking.id, order.orderId);
    return NextResponse.json(
      { order_id: order.orderId, redirect_url: order.redirectUrl, bookingId: booking.id },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof BogConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof BogApiError) {
      return NextResponse.json({ error: err.message || "Bank of Georgia rejected the payment order." }, { status: 502 });
    }
    return NextResponse.json({ error: "Could not start the card payment." }, { status: 502 });
  }
}
