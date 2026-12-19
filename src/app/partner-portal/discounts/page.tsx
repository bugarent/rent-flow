import { requirePartner } from "@/lib/auth/guards";
import { PartnerDiscountsPanel } from "@/components/partner/partner-discounts-panel";
import { TourPartnerDiscountsPanel } from "@/components/partner/tour-partner-discounts-panel";
import { prisma } from "@/lib/prisma";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";

export default async function PartnerDiscountsPage() {
  const session = await requirePartner();
  const active = await resolveActivePartner(session.user.id, session.user.email).catch(() => null);
  if (active?.id) {
    const partner = await prisma.partner.findUnique({ where: { id: active.id } }).catch(() => null);
    if (partner) {
      const settings = await resolveCompanySettings(partner).catch(() => null);
      if (settings && primaryBusinessSector(settings.businessSectors) === "tour") {
        return <TourPartnerDiscountsPanel />;
      }
    }
  }
  return <PartnerDiscountsPanel />;
}
