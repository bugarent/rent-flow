/**
 * Tour checkouts that still wait for the online payment.
 * Legacy rows ("") and bookings with nothing due online ("NONE") stay visible.
 */
export const TOUR_AWAITING_PAYMENT_STATUSES = ["UNPAID", "FAILED"];

export function isTourBookingAwaitingPayment(paymentStatus: string | null | undefined): boolean {
  return TOUR_AWAITING_PAYMENT_STATUSES.includes(String(paymentStatus || "").trim().toUpperCase());
}

export function visibleTourBookingsWhere() {
  return { paymentStatus: { notIn: TOUR_AWAITING_PAYMENT_STATUSES } };
}
