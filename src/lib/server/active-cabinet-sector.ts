import "server-only";

import { primaryBusinessSector, type PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { prisma } from "@/lib/prisma";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";

/** Sector of the open cabinet. The remembered sector is only a fallback when the cabinet cannot be read. */
export async function readActiveCabinetSector(
  userId: string,
  email?: string | null,
): Promise<PartnerBusinessSector | null> {
  try {
    const active = await resolveActivePartner(userId, email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) return primaryBusinessSector((await resolveCompanySettings(partner)).businessSectors);
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  return readPartnerPrimarySector();
}
