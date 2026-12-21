import "server-only";

import { prisma } from "@/lib/prisma";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { tourHasEnded } from "@/lib/server/tour-review-invites";
import { listCatalogTours } from "@/lib/server/tour-listings-store";

async function durationHoursForBooking(tourId: string, tourTitle: string) {
  try {
    const listing = await prisma.tourListing.findUnique({ where: { id: tourId } });
    if (listing?.durationHours) return listing.durationHours;
  } catch {
    /* catalog fallback below */
  }
  const tours = await listCatalogTours().catch(() => []);
  return tours.find((tour) => tour.id === tourId || tour.title === tourTitle)?.durationHours || 2;
}

export async function captureHeldTourPayment(bookingId: string) {
  await ensureTourTables();
  const booking = await prisma.tourBooking.findUnique({ where: { id: bookingId } });
  if (!booking || booking.paymentStatus !== "HELD") return { captured: false };
  const orderId = booking.paymentOrderId.trim();
  const authId = booking.paymentAuthId.trim();
  try {
    if (authId) {
      const { capturePaypalAuthorization } = await import("@/lib/payments/paypal-client");
      const captured = await capturePaypalAuthorization(authId);
      if (captured.status !== "COMPLETED" && captured.status !== "CAPTURED") {
        return { captured: false };
      }
    } else if (orderId) {
      const { approveBogPreauthorization } = await import("@/lib/payments/bog-client");
      await approveBogPreauthorization(orderId, `Tour ${booking.reference} completed`);
      await prisma.tourBooking.update({
        where: { id: booking.id },
        data: { paymentStatus: "CAPTURING" },
      });
      return { captured: false, pending: true };
    } else {
      return { captured: false };
    }
    await prisma.tourBooking.update({
      where: { id: booking.id },
      data: { paymentStatus: "PAID" },
    });
    return { captured: true };
  } catch (error) {
    console.warn("[tour-hold] capture failed", booking.reference, error);
    return { captured: false };
  }
}

export async function releaseHeldTourPayment(bookingId: string) {
  await ensureTourTables();
  const booking = await prisma.tourBooking.findUnique({ where: { id: bookingId } });
  if (!booking || (booking.paymentStatus !== "HELD" && booking.paymentStatus !== "CAPTURING")) {
    return { released: false };
  }
  try {
    if (booking.paymentAuthId.trim()) {
      const { voidPaypalAuthorization } = await import("@/lib/payments/paypal-client");
      await voidPaypalAuthorization(booking.paymentAuthId);
    } else if (booking.paymentOrderId.trim()) {
      const { cancelBogPreauthorization } = await import("@/lib/payments/bog-client");
      await cancelBogPreauthorization(booking.paymentOrderId, `Tour ${booking.reference} cancelled`);
    }
    await prisma.tourBooking.update({
      where: { id: booking.id },
      data: { paymentStatus: "RELEASED" },
    });
    return { released: true };
  } catch (error) {
    console.warn("[tour-hold] release failed", booking.reference, error);
    return { released: false };
  }
}

const HOLD_CAPTURE_AFTER_MS = 25 * 24 * 60 * 60 * 1000;

export async function captureDueTourHolds() {
  await ensureTourTables();
  const rows = await prisma.tourBooking.findMany({
    where: { paymentStatus: "HELD", status: { notIn: ["CANCELLED", "UNFULFILLED"] } },
    take: 40,
  });
  let captured = 0;
  for (const row of rows) {
    const hours = await durationHoursForBooking(row.tourId, row.tourTitle);
    const heldAt = row.paymentHeldAt?.getTime() || 0;
    const holdExpiring = heldAt > 0 && Date.now() - heldAt >= HOLD_CAPTURE_AFTER_MS;
    if (!tourHasEnded(row.tourDate, row.timeslot, hours) && !holdExpiring) continue;
    const result = await captureHeldTourPayment(row.id);
    if (result.captured || result.pending) captured += 1;
  }
  return { checked: rows.length, captured };
}
