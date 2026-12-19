import { redirect } from "next/navigation";
import { PaypalApiError, capturePaypalCheckoutOrder } from "@/lib/payments/paypal-client";
import { getTourBookingForPayment, markTourBookingPaid } from "@/lib/server/tour-booking-payment";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function first(value: string | string[] | undefined) {
  if (Array.isArray(value)) return String(value[0] || "");
  return String(value || "");
}

export default async function TourPaypalReturnPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) || {};
  const token = first(sp.token).trim();
  const bookingIdParam = first(sp.bookingId).trim();
  const ref = first(sp.ref).trim();
  const fail = new URLSearchParams();
  if (bookingIdParam) fail.set("bookingId", bookingIdParam);
  if (ref) fail.set("ref", ref);

  if (!token) redirect(`/tours/payment/fail?${fail.toString()}`);

  let bookingId = bookingIdParam;
  let paidOk = false;
  try {
    const captured = await capturePaypalCheckoutOrder(token);
    bookingId = (captured.customId || bookingIdParam).trim();
    paidOk =
      captured.status === "COMPLETED" || captured.status === "CAPTURED" || captured.status === "APPROVED";
  } catch (err) {
    if (err instanceof PaypalApiError) {
      console.error("[tour paypal/return] capture failed", err.status, err.message);
    }
    redirect(`/tours/payment/fail?${fail.toString()}`);
  }

  if (!paidOk || !bookingId) redirect(`/tours/payment/fail?${fail.toString()}`);
  const booking = await getTourBookingForPayment(bookingId);
  if (!booking) redirect(`/tours/payment/fail?${fail.toString()}`);
  await markTourBookingPaid(booking.id, token);
  const ok = new URLSearchParams({ bookingId: booking.id, ref: booking.reference });
  redirect(`/tours/payment/success?${ok.toString()}`);
}
