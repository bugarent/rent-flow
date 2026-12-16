import { requirePartner } from "@/lib/auth/guards";
import { PartnerFleetCalendar } from "@/components/partner/partner-fleet-calendar";
import { PartnerSectorHome } from "@/components/partner/partner-sector-home";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { parseBusinessSectors, partnerHasSector } from "@/lib/partners/business-sectors";
import { formatHotelCode, formatTourCode } from "@/lib/ids";
import { isDbOfflineError } from "@/lib/server/db-errors";

/** Default landing after partner login: fleet calendar, or tour/hotel cabinet home. */
export default async function PartnerPortalHomePage() {
  const session = await requirePartner();
  let settings = parseCompanySettings(null);
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { companySettings: true },
      });
      if (partner) settings = parseCompanySettings(partner.companySettings);
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const sectors = parseBusinessSectors(settings.businessSectors);
  const hasFleet = partnerHasSector(sectors, "fleet");
  if (!hasFleet && (sectors.includes("tour") || sectors.includes("hotel"))) {
    return (
      <PartnerSectorHome
        sectors={sectors}
        tourCode={formatTourCode(settings.tourSequentialNumber)}
        hotelCode={formatHotelCode(settings.hotelSequentialNumber)}
      />
    );
  }

  return <PartnerFleetCalendar />;
}
