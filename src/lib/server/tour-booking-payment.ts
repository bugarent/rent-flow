import "server-only";

import { prisma } from "@/lib/prisma";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { markTourBookingUnread } from "@/lib/server/tour-booking-unread-store";
import { notifyTourPartnerOfBooking } from "@/lib/server/notify-tour-booking";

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

export async function attachTourPaymentOrder(bookingId: string, orderId: string) {
  await ensureTourTables();
  await prisma.tourBooking.update({
    where: { id: bookingId },
    data: { paymentOrderId: orderId, paymentStatus: "UNPAID" },
  });
}

export async function markTourBookingHeld(bookingId: string, orderId?: string, authId?: string) {
  await ensureTourTables();
  const current = await prisma.tourBooking.findUnique({ where: { id: bookingId } });
  if (!current) return { updated: false };
  if (current.paymentStatus === "PAID" || current.paymentStatus === "HELD") return { updated: false };
  await prisma.tourBooking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: "HELD",
      paymentHeldAt: new Date(),
      ...(orderId ? { paymentOrderId: orderId } : {}),
      ...(authId ? { paymentAuthId: authId } : {}),
    },
  });
  try {
    await markTourBookingUnread(bookingId);
    await notifyTourPartnerOfBooking(bookingId);
  } catch (error) {
    console.warn("[tour-payment] partner notice failed", error);
  }
  return { updated: true };
}

export async function markTourBookingPaid(bookingId: string, orderId?: string) {
  await ensureTourTables();
  const current = await prisma.tourBooking.findUnique({ where: { id: bookingId } });
  if (!current) return { updated: false };
  if (current.paymentStatus === "PAID") return { updated: false };
  await prisma.tourBooking.update({
    where: { id: bookingId },
    data: {
      paymentStatus: "PAID",
      ...(orderId ? { paymentOrderId: orderId } : {}),
    },
  });
  try {
    await markTourBookingUnread(bookingId);
    await notifyTourPartnerOfBooking(bookingId);
  } catch (error) {
    console.warn("[tour-payment] partner notice failed", error);
  }
  return { updated: true };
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
    await ensureTourTables();
    await prisma.tourBooking.update({
      where: { id: booking.id },
      data: { paymentStatus: "FAILED" },
    });
  }
  return true;
}
