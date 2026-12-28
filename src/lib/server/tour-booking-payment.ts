import "server-only";

import { prisma } from "@/lib/prisma";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { markTourBookingUnread } from "@/lib/server/tour-booking-unread-store";
import { notifyTourPartnerOfBooking } from "@/lib/server/notify-tour-booking";
import { TOUR_AWAITING_PAYMENT_STATUSES } from "@/lib/tours/tour-booking-visibility";

export async function getTourBookingForPayment(id: string) {
  await ensureTourTables();
  const row = await prisma.tourBooking.findUnique({ where: { id } });
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    onlineEur: Number(row.onlineEur) || 0,
    cashDueEur: Number(row.cashDueEur) || 0,
    totalEur: Number(row.totalEur) || 0,
    paymentStatus: row.paymentStatus || "",
    paymentOrderId: row.paymentOrderId || "",
    email: row.email,
  };
}

export async function findTourBookingByPaymentOrderId(orderId: string) {
  const id = orderId.trim();
  if (!id) return null;
  await ensureTourTables();
  const row = await prisma.tourBooking.findFirst({ where: { paymentOrderId: id } });
  if (!row) return null;
  return getTourBookingForPayment(row.id);
}

const awaitingPayment = { in: TOUR_AWAITING_PAYMENT_STATUSES };

async function announceTourBooking(bookingId: string) {
  try {
    await markTourBookingUnread(bookingId);
    await notifyTourPartnerOfBooking(bookingId);
  } catch (error) {
    console.warn("[tour-payment] partner notice failed", error);
  }
}

export async function attachTourPaymentOrder(bookingId: string, orderId: string) {
  await ensureTourTables();
  await prisma.tourBooking.updateMany({
    where: { id: bookingId, paymentStatus: awaitingPayment },
    data: { paymentOrderId: orderId, paymentStatus: "UNPAID" },
  });
}

export async function markTourBookingHeld(bookingId: string, orderId?: string, authId?: string) {
  await ensureTourTables();
  const { count } = await prisma.tourBooking.updateMany({
    where: { id: bookingId, paymentStatus: awaitingPayment },
    data: {
      paymentStatus: "HELD",
      paymentHeldAt: new Date(),
      ...(orderId ? { paymentOrderId: orderId } : {}),
      ...(authId ? { paymentAuthId: authId } : {}),
    },
  });
  if (!count) return { updated: false };
  await announceTourBooking(bookingId);
  return { updated: true };
}

export async function markTourBookingPaid(bookingId: string, orderId?: string) {
  await ensureTourTables();
  const data = {
    paymentStatus: "PAID",
    ...(orderId ? { paymentOrderId: orderId } : {}),
  };
  const first = await prisma.tourBooking.updateMany({
    where: { id: bookingId, paymentStatus: awaitingPayment },
    data,
  });
  if (first.count) {
    await announceTourBooking(bookingId);
    return { updated: true };
  }
  // Capture of an existing hold: the booking was already announced.
  const captured = await prisma.tourBooking.updateMany({
    where: { id: bookingId, paymentStatus: { in: ["HELD", "CAPTURING"] } },
    data,
  });
  return { updated: captured.count > 0 };
}

/** BOG callback tour branch. Returns true when the order belongs to a tour booking. */
export async function handleTourBogCallback(input: {
  bogOrderId: string;
  externalId: string;
  statusKey: string;
}) {
  const booking =
    (input.externalId ? await getTourBookingForPayment(input.externalId) : null) ||
    (input.bogOrderId ? await findTourBookingByPaymentOrderId(input.bogOrderId) : null);
  if (!booking) return false;
  if (input.statusKey === "blocked") {
    await markTourBookingHeld(booking.id, input.bogOrderId || booking.paymentOrderId);
  } else if (input.statusKey === "completed") {
    await markTourBookingPaid(booking.id, input.bogOrderId || booking.paymentOrderId);
  } else if (input.statusKey === "rejected") {
    await prisma.tourBooking.updateMany({
      where: { id: booking.id, paymentStatus: "UNPAID" },
      data: { paymentStatus: "FAILED" },
    });
  }
  return true;
}

const BOG_ORDER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ask BOG directly, in case its callback is late or was missed. */
export async function syncTourBogPayment(booking: {
  id: string;
  paymentStatus: string;
  paymentOrderId: string;
}) {
  if (booking.paymentStatus !== "UNPAID" || !BOG_ORDER_ID.test(booking.paymentOrderId)) return;
  const { bogCredentialsConfigured } = await import("@/lib/payments/bog-config");
  if (!bogCredentialsConfigured()) return;
  try {
    const { getBogPaymentDetails } = await import("@/lib/payments/bog-client");
    const details = await getBogPaymentDetails(booking.paymentOrderId);
    if (details.externalOrderId !== booking.id) return;
    await handleTourBogCallback({
      bogOrderId: booking.paymentOrderId,
      externalId: booking.id,
      statusKey: details.statusKey,
    });
  } catch (error) {
    console.warn("[tour-payment] BOG status check failed", error);
  }
}

const SYNC_EVERY_MS = 60_000;
let lastPendingSync = 0;

export async function syncPendingTourBogPayments() {
  if (Date.now() - lastPendingSync < SYNC_EVERY_MS) return;
  lastPendingSync = Date.now();
  try {
    const { bogCredentialsConfigured } = await import("@/lib/payments/bog-config");
    if (!bogCredentialsConfigured()) return;
    await ensureTourTables();
    const rows = await prisma.tourBooking.findMany({
      where: {
        paymentStatus: "UNPAID",
        paymentOrderId: { not: "" },
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, paymentStatus: true, paymentOrderId: true },
      take: 5,
    });
    await Promise.all(rows.map((row) => syncTourBogPayment(row)));
  } catch (error) {
    console.warn("[tour-payment] pending sync failed", error);
  }
}

