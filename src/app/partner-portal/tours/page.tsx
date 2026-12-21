import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { PARTNER_BASE } from "@/lib/routes";
import { PartnerSectorHome } from "@/components/partner/partner-sector-home";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { parseBusinessSectors } from "@/lib/partners/business-sectors";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { formatTourCode } from "@/lib/ids";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listPartnerCabinetTours } from "@/lib/server/tour-listings-store";

/** Tour cabinet list. Fleet partners stay on the calendar. */
export default async function PartnerToursPage() {
  const session = await requirePartner();
  let settings = parseCompanySettings(null);
  let partnerId = "";
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      partnerId = active.id;
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) settings = await resolveCompanySettings(partner);
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const sectors = parseBusinessSectors(settings.businessSectors);
  const remembered = await readPartnerPrimarySector();
  const tourCabinet =
    (sectors.includes("tour") && !sectors.includes("fleet")) ||
    (sectors.length === 0 && remembered === "tour");
  if (!tourCabinet) redirect(PARTNER_BASE);

  const tourCode = formatTourCode(settings.tourSequentialNumber);
  const tours = await listPartnerCabinetTours(partnerId, tourCode || "");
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
        moderationStatus: tour.moderationStatus,
        rejectionNote: tour.rejectionNote,
      }))}
    />
  );
}
