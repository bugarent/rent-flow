import "server-only";

import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listFileCarsForPartner } from "@/lib/server/partner-cars-store";
import { getFileBooking, listFileBookingsForCars, updateFileBooking } from "@/lib/server/customer-bookings-store";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { listPartnerConfirmedBookingIds } from "@/lib/server/partner-booking-response-store";
import { FLEET_RESPONSE_SINCE_ISO } from "@/lib/bookings/booking-acknowledgment";
import {
  isBookingVisibleBeforePaymentGate,
  prismaExcludeUnpaidOnlineCheckout,
} from "@/lib/bookings/payment-visibility";

export const FLEET_RESPONSE_SINCE = new Date(FLEET_RESPONSE_SINCE_ISO);

/** Bookings the fleet partner still has to confirm or reject. Rejecting sets UNFULFILLED, which clears it. */
export async function listFleetPartnerPendingResponseIds(session: {
  user: { id: string; email?: string | null };
}): Promise<string[]> {
  let partnerId: string | undefined;
  let countryCabinetOnly = false;
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      partnerId = active.id;
      countryCabinetOnly = active.isCountryCabinet;
    }
  } catch {
    /* file fleet still applies */
  }

  const carIds = new Set<string>();
  if (partnerId && !partnerId.startsWith("file-partner-")) {
    try {
      const cars = await prisma.car.findMany({ where: { partnerId }, select: { id: true } });
      for (const car of cars) carIds.add(car.id);
    } catch (error) {
      if (!isDbOfflineError(error)) console.warn("[partner-booking-pending] cars", error);
    }
  }
  try {
    const fileCars = await listFileCarsForPartner(
      countryCabinetOnly
        ? { partnerId: partnerId || undefined, partnerIdOnly: true }
        : { userId: session.user.id, email: session.user.email, partnerId },
    );
    for (const car of fileCars) carIds.add(car.id);
  } catch {
    /* prisma cars still apply */
  }
  if (!carIds.size) return [];

  const confirmed = await listPartnerConfirmedBookingIds();
  const now = new Date();
  const pending = new Set<string>();

  try {
    const rows = await prisma.booking.findMany({
      where: {
        carId: { in: [...carIds] },
        status: { in: ["PENDING", "CONFIRMED"] },
        createdAt: { gte: FLEET_RESPONSE_SINCE },
        dropoffAt: { gt: now },
        ...prismaExcludeUnpaidOnlineCheckout(),
      },
      select: { id: true },
    });
    for (const row of rows) if (!confirmed.has(row.id)) pending.add(row.id);
  } catch (error) {
    if (!isDbOfflineError(error)) console.warn("[partner-booking-pending] bookings", error);
  }

  try {
    const to = new Date(now.getTime() + 2 * 365 * 24 * 60 * 60 * 1000);
    const fileBookings = await listFileBookingsForCars([...carIds], FLEET_RESPONSE_SINCE, to);
    for (const b of fileBookings) {
      if (b.status !== "PENDING" && b.status !== "CONFIRMED") continue;
      if (confirmed.has(b.id)) continue;
      if (new Date(b.createdAt).getTime() < FLEET_RESPONSE_SINCE.getTime()) continue;
      if (new Date(b.dropoffAt).getTime() <= now.getTime()) continue;
      if (
        !isBookingVisibleBeforePaymentGate({
          paymentProvider: b.paymentProvider,
          paymentStatus: b.paymentStatus,
        })
      ) {
        continue;
      }
      pending.add(b.id);
    }
  } catch {
    /* ignore */
  }

  return [...pending];
}

/** Older visible car bookings may still be PENDING; acknowledging settles them as confirmed. */
export async function confirmPendingCarBooking(bookingId: string, kind: "db" | "file") {
  try {
    if (kind === "db") {
      await prisma.booking.updateMany({
        where: { id: bookingId, status: "PENDING", ...prismaExcludeUnpaidOnlineCheckout() },
        data: { status: "CONFIRMED" },
      });
      return;
    }
    const file = await getFileBooking(bookingId);
    if (file?.status === "PENDING" && isBookingVisibleBeforePaymentGate(file)) {
      await updateFileBooking(bookingId, { status: "CONFIRMED" });
    }
  } catch (error) {
    console.warn("[partner-booking-pending] confirm", error);
  }
}
