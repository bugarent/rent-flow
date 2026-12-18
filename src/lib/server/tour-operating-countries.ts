import "server-only";

import { requirePartner } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { isDbOfflineError } from "@/lib/server/db-errors";

/** Operating countries from the tour partner's company settings. Empty when none are saved. */
export async function readPartnerOperatingIso2s(): Promise<string[]> {
  const session = await requirePartner();
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (!active?.id) return [];
    const partner = await prisma.partner.findUnique({
      where: { id: active.id },
      select: { id: true, companySettings: true },
    });
    if (!partner) return [];
    const settings = await resolveCompanySettings(partner);
    return (settings.deliveryCountryIso2s || [])
      .map((iso) => String(iso || "").trim().toUpperCase())
      .filter((iso) => /^[A-Z]{2}$/.test(iso));
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
    return [];
  }
}
