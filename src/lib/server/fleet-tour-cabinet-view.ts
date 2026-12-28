import "server-only";

import { prisma } from "@/lib/prisma";
import type { AdminTourCard, FleetTourCabinetView } from "@/lib/admin/admin-tour-card";
import { formatTourCode } from "@/lib/ids";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { getTourCabinetForParent } from "@/lib/server/partner-tour-cabinets-store";
import { listPartnerCabinetTours, type PartnerCabinetTour } from "@/lib/server/tour-listings-store";

export function toAdminTourCard(tour: PartnerCabinetTour): AdminTourCard {
  return {
    slug: tour.slug,
    title: tour.title,
    summary: tour.summary,
    locationName: tour.locationName,
    countryName: tour.countryName,
    durationLabel: tour.durationLabel,
    priceEur: tour.priceEur,
    imageUrl: tour.imageUrls[0] || "",
    imageAlt: tour.imageAlt,
    moderationStatus: tour.moderationStatus,
    rejectionNote: tour.rejectionNote,
  };
}

/** The car partner's tours cabinet while the tour offer is approved and switched on. */
export async function loadFleetTourCabinetView(fleetPartnerId: string): Promise<FleetTourCabinetView | null> {
  const app = await getTourCabinetForParent(fleetPartnerId);
  if (!app?.childPartnerId || !tourCabinetIsLive(app)) return null;

  const child = await prisma.partner.findUnique({
    where: { id: app.childPartnerId },
    select: { id: true, status: true, parentPartnerId: true, companySettings: true },
  });
  if (!child || child.parentPartnerId !== fleetPartnerId || !partnerCanAccessPortal(child.status)) return null;

  const settings = await resolveCompanySettings(child);
  if (primaryBusinessSector(settings.businessSectors) !== "tour") return null;
  const partnerCode = formatTourCode(settings.tourSequentialNumber) || child.id;
  const tours = await listPartnerCabinetTours(child.id, partnerCode);
  return { partnerId: child.id, partnerCode, tours: tours.map(toAdminTourCard) };
}
