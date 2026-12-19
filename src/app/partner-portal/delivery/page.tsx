import { requirePartner } from "@/lib/auth/guards";
import { PartnerDeliveryPanel } from "@/components/partner/partner-delivery-panel";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { parseBusinessSectors, primaryBusinessSector } from "@/lib/partners/business-sectors";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";

export default async function PartnerDeliveryPage() {
  const session = await requirePartner();
  let tourCabinet = (await readPartnerPrimarySector()) === "tour";
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) {
        const settings = await resolveCompanySettings(partner);
        const sectors = parseBusinessSectors(settings.businessSectors);
        tourCabinet = primaryBusinessSector(sectors) === "tour";
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  return <PartnerDeliveryPanel tourCabinet={tourCabinet} />;
}
