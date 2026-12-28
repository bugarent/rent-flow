import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { PARTNER_BASE } from "@/lib/routes";
import { PartnerFleetCalendar } from "@/components/partner/partner-fleet-calendar";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { isTourOnlySector } from "@/lib/partners/business-sectors";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { isDbOfflineError } from "@/lib/server/db-errors";

/** Default landing after partner login: fleet calendar, or "My tours" for tour cabinets. */
export default async function PartnerPortalHomePage() {
  const session = await requirePartner();
  let settings = parseCompanySettings(null);
  let loaded = false;
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) {
        settings = await resolveCompanySettings(partner);
        loaded = true;
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  // A loaded cabinet with no sector is a car cabinet; the remembered sector may be left over from tours.
  const tourCabinet = loaded
    ? isTourOnlySector(settings.businessSectors)
    : (await readPartnerPrimarySector()) === "tour";
  if (tourCabinet) {
    redirect(`${PARTNER_BASE}/tours`);
  }

  return <PartnerFleetCalendar />;
}
