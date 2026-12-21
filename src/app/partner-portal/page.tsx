import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { PARTNER_BASE } from "@/lib/routes";
import { PartnerFleetCalendar } from "@/components/partner/partner-fleet-calendar";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { parseBusinessSectors } from "@/lib/partners/business-sectors";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { isDbOfflineError } from "@/lib/server/db-errors";

/** Default landing after partner login: fleet calendar, or "My tours" for tour cabinets. */
export default async function PartnerPortalHomePage() {
  const session = await requirePartner();
  let settings = parseCompanySettings(null);
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) {
        settings = await resolveCompanySettings(partner);
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const sectors = parseBusinessSectors(settings.businessSectors);
  const remembered = await readPartnerPrimarySector();
  const tourCabinet =
    (sectors.includes("tour") && !sectors.includes("fleet")) ||
    (sectors.length === 0 && remembered === "tour");
  if (tourCabinet) {
    redirect(`${PARTNER_BASE}/tours`);
  }

  return <PartnerFleetCalendar />;
}
