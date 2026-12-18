import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { PARTNER_BASE } from "@/lib/routes";
import { PartnerFleetCalendar } from "@/components/partner/partner-fleet-calendar";
import { PartnerSectorHome } from "@/components/partner/partner-sector-home";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { parseBusinessSectors, partnerHasSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listPartnerActiveTours, listTourBookingFlags } from "@/lib/server/tour-listings-store";
import { unseenPartnerTourBookingIds } from "@/lib/server/tour-booking-unread-store";

/** Default landing after partner login: fleet calendar, or tour cabinet home. */
export default async function PartnerPortalHomePage() {
  const session = await requirePartner();
  let settings = parseCompanySettings(null);
  let partnerId = "";
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) {
        partnerId = partner.id;
        settings = await resolveCompanySettings(partner);
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const sectors = parseBusinessSectors(settings.businessSectors);
  const hasFleet = partnerHasSector(sectors, "fleet");
  if (!hasFleet && sectors.includes("tour")) {
    const tourCode = formatTourCode(settings.tourSequentialNumber);
    let openBookings = false;
    try {
      openBookings = (await unseenPartnerTourBookingIds(await listTourBookingFlags(partnerId, tourCode || ""))).length > 0;
    } catch (error) {
      if (!isDbOfflineError(error)) console.warn("[partner-home] tour booking notice", error);
    }
    if (openBookings) redirect(`${PARTNER_BASE}/bookings`);
    const tours = await listPartnerActiveTours(tourCode || "");
    return (
      <PartnerSectorHome
        sectors={sectors}
        tourCode={tourCode}
        tours={tours.map((tour) => ({
          slug: tour.slug,
          title: tour.title,
          summary: tour.summary,
          locationName: tour.locationName,
          priceEur: tour.priceEur,
          durationLabel: tour.durationLabel,
          imageUrl: tour.imageUrls[0] || "",
          imageAlt: tour.imageAlt,
        }))}
      />
    );
  }

  return <PartnerFleetCalendar />;
}
