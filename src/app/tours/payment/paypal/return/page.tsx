import { redirect } from "next/navigation";
import { PaypalApiError, authorizePaypalCheckoutOrder } from "@/lib/payments/paypal-client";
import {
  findTourBookingByPaymentOrderId,
  getTourBookingForPayment,
  markTourBookingHeld,
} from "@/lib/server/tour-booking-payment";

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
  let heldOk = false;
  let authorizationId = "";
  try {
    const authorized = await authorizePaypalCheckoutOrder(token);
    bookingId =
      String(authorized.customId || "").trim() ||
      (await findTourBookingByPaymentOrderId(token))?.id ||
      "";
    authorizationId = authorized.authorizationId;
    heldOk =
      Boolean(authorizationId) &&
      (authorized.status === "CREATED" ||
        authorized.status === "CAPTURED" ||
        authorized.status === "PENDING" ||
        authorized.status === "COMPLETED");
  } catch (err) {
    if (err instanceof PaypalApiError) {
      console.error("[tour paypal/return] authorize failed", err.status, err.message);
    }
    redirect(`/tours/payment/fail?${fail.toString()}`);
  }

  if (!heldOk || !bookingId) redirect(`/tours/payment/fail?${fail.toString()}`);
  const booking = await getTourBookingForPayment(bookingId);
  if (!booking) redirect(`/tours/payment/fail?${fail.toString()}`);
  await markTourBookingHeld(booking.id, token, authorizationId);
  const ok = new URLSearchParams({ bookingId: booking.id, ref: booking.reference });
  redirect(`/tours/payment/success?${ok.toString()}`);
}
