import "server-only";

import { LOCAL_PARTNER_ID } from "@/lib/auth/local-partner-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import type { TourOfferState } from "@/lib/partners/tour-offer-state";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import {
  readCompanySettingsFile,
  resolveCompanySettings,
} from "@/lib/server/partner-company-settings-store";
import { getTourCabinetForParent } from "@/lib/server/partner-tour-cabinets-store";

export async function rootIsFleet(rootId: string): Promise<boolean> {
  try {
    const partner = await prisma.partner.findUnique({
      where: { id: rootId },
      select: { id: true, companySettings: true, companyName: true, email: true, phone: true },
    });
    if (partner) {
      const settings = await resolveCompanySettings(partner);
      return primaryBusinessSector(settings.businessSectors) !== "tour";
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const file = await readCompanySettingsFile(rootId).catch(() => null);
  if (file) return primaryBusinessSector(file.businessSectors) !== "tour";
  // Local / file fleet cabinets have no Prisma row until they are saved online.
  return rootId === LOCAL_PARTNER_ID || rootId.startsWith("file-partner-");
}

export async function loadTourOfferSeed(rootId: string): Promise<TourOfferState> {
  const [row, canRequest] = await Promise.all([getTourCabinetForParent(rootId), rootIsFleet(rootId)]);
  return {
    canRequest,
    status: row?.status ?? null,
    enabled: Boolean(row?.enabled),
    live: tourCabinetIsLive(row),
  };
}
