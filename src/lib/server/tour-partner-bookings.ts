import "server-only";

import { prisma } from "@/lib/prisma";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import { listTourBookings } from "@/lib/server/tour-listings-store";
import type { TourBookingView } from "@/lib/tours/tour-booking-view";

/** Tour cabinet bookings. Null when this partner is not a tour partner, so the car list stays in place. */
export async function tourPartnerBookingsForSession(
  userId: string,
  email?: string | null,
): Promise<TourBookingView[] | null> {
  const active = await resolveActivePartner(userId, email);
  if (!active?.id) return null;
  const partner = await prisma.partner.findUnique({ where: { id: active.id } });
  if (!partner) return null;
  const settings = await resolveCompanySettings(partner);
  if (primaryBusinessSector(settings.businessSectors) !== "tour") return null;
  try {
    return await listTourBookings(partner.id, formatTourCode(settings.tourSequentialNumber) || "");
  } catch (error) {
    console.warn("[tour-bookings] partner list failed", error);
    return [];
  }
}
