import "server-only";

import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listFileCarsForPartner } from "@/lib/server/partner-cars-store";
import { listFileBookingsForCars } from "@/lib/server/customer-bookings-store";
import { listPartnerUpdatedBookingIds } from "@/lib/server/partner-booking-update-store";
import { resolveActivePartner } from "@/lib/server/active-partner";

/** Unread fleet booking updates that belong to the signed-in car partner. */
export async function listFleetPartnerUpdatedUnreadIds(session: {
  user: { id: string; email?: string | null };
}): Promise<string[]> {
  const updated = await listPartnerUpdatedBookingIds();
  if (!updated.length) return [];
  const updatedSet = new Set(updated);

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
      const cars = await prisma.car.findMany({
        where: { partnerId },
        select: { id: true },
      });
      for (const car of cars) carIds.add(car.id);
    } catch (error) {
      if (!isDbOfflineError(error)) {
        console.warn("[partner-booking-update-unread] cars", error);
      }
    }
  }

  try {
    const fileCars = await listFileCarsForPartner(
      countryCabinetOnly
        ? { partnerId: partnerId || undefined, partnerIdOnly: true }
        : {
            userId: session.user.id,
            email: session.user.email,
            partnerId,
          },
    );
    for (const car of fileCars) carIds.add(car.id);
  } catch {
    /* prisma cars still apply */
  }

  const owned = new Set<string>();
  if (carIds.size) {
    try {
      const rows = await prisma.booking.findMany({
        where: { id: { in: [...updatedSet] }, carId: { in: [...carIds] } },
        select: { id: true },
      });
      for (const row of rows) owned.add(row.id);
    } catch (error) {
      if (!isDbOfflineError(error)) {
        console.warn("[partner-booking-update-unread] bookings", error);
      }
    }
    try {
      const from = new Date();
      from.setFullYear(from.getFullYear() - 3);
      const to = new Date();
      to.setFullYear(to.getFullYear() + 2);
      const fileBookings = await listFileBookingsForCars([...carIds], from, to, {
        includeCancelled: true,
      });
      for (const booking of fileBookings) {
        if (updatedSet.has(booking.id)) owned.add(booking.id);
      }
    } catch {
      /* ignore */
    }
  }

  return updated.filter((id) => owned.has(id));
}
