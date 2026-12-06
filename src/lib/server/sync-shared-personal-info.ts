import "server-only";

import { prisma } from "@/lib/prisma";
import type { PartnerCompanySettings } from "@/lib/partners/company-settings";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { mergeSharedPersonalInfo, pickSharedPersonalInfo } from "@/lib/partners/shared-personal-info";
import {
  resolveCompanySettings,
  writeCompanySettingsFile,
} from "@/lib/server/partner-company-settings-store";
import { isDbOfflineError } from "@/lib/server/db-errors";

function contactPatchFromShared(settings: PartnerCompanySettings) {
  const contactName =
    `${settings.firstName || ""} ${settings.lastName || ""}`.trim() ||
    settings.legalName ||
    settings.title ||
    undefined;
  return {
    companyName: (settings.title || settings.legalName || "").slice(0, 120) || undefined,
    contactName: contactName?.slice(0, 120),
    representativeFirstName: settings.firstName || null,
    representativeLastName: settings.lastName || null,
    email: settings.email || undefined,
    phone: settings.primaryPhone || undefined,
    secondaryPhone: settings.secondaryPhone || null,
    logoUrl: settings.logoUrl || null,
    messengers: [
      ...new Set([
        ...(settings.primaryMessengers || []),
        ...(settings.secondaryMessengers || []),
      ]),
    ],
  };
}

/**
 * Keep personal-info identity identical on the root partner and every country cabinet.
 * Fleet / delivery / extras / seasonal stay per cabinet.
 */
export async function syncSharedPersonalInfoAcrossCabinets(input: {
  actorPartnerId: string;
  sharedFrom: PartnerCompanySettings;
}): Promise<void> {
  const actorId = input.actorPartnerId.trim();
  if (!actorId) return;

  let rootId = actorId;
  const siblingIds: string[] = [];

  try {
    const actor = await prisma.partner.findUnique({
      where: { id: actorId },
      select: { id: true, parentPartnerId: true },
    });
    if (!actor) return;
    rootId = actor.parentPartnerId || actor.id;
    const children = await prisma.partner.findMany({
      where: { parentPartnerId: rootId },
      select: { id: true },
    });
    siblingIds.push(...children.map((c) => c.id));
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
    return;
  }

  const familyIds = [...new Set([rootId, ...siblingIds, actorId])];
  const shared = pickSharedPersonalInfo(input.sharedFrom);
  const contact = contactPatchFromShared(input.sharedFrom);

  for (const id of familyIds) {
    try {
      const row = await prisma.partner.findUnique({ where: { id } });
      if (!row) continue;
      const current = await resolveCompanySettings(row);
      const merged = mergeSharedPersonalInfo(current, {
        ...current,
        ...shared,
      });
      await prisma.partner.update({
        where: { id },
        data: {
          companySettings: merged,
          ...(contact.companyName ? { companyName: contact.companyName } : {}),
          ...(contact.contactName ? { contactName: contact.contactName } : {}),
          representativeFirstName: contact.representativeFirstName,
          representativeLastName: contact.representativeLastName,
          ...(contact.email ? { email: contact.email } : {}),
          ...(contact.phone ? { phone: contact.phone } : {}),
          secondaryPhone: contact.secondaryPhone,
          logoUrl: contact.logoUrl,
          messengers: contact.messengers,
        },
      });
      await writeCompanySettingsFile(id, merged);
    } catch (error) {
      console.warn("[syncSharedPersonalInfo]", id, error);
    }
  }
}

/** When opening a country cabinet, show the root's personal-info identity. */
export async function overlayRootPersonalInfo(
  activePartner: { id: string; parentPartnerId?: string | null; companySettings?: unknown },
  settings: PartnerCompanySettings,
): Promise<PartnerCompanySettings> {
  const rootId = activePartner.parentPartnerId;
  if (!rootId) return settings;
  try {
    const root = await prisma.partner.findUnique({ where: { id: rootId } });
    if (!root) return settings;
    const rootSettings = await resolveCompanySettings(root);
    return mergeSharedPersonalInfo(settings, rootSettings);
  } catch {
    try {
      const { readCompanySettingsFile } = await import("@/lib/server/partner-company-settings-store");
      const file = await readCompanySettingsFile(rootId);
      if (!file) return settings;
      return mergeSharedPersonalInfo(settings, parseCompanySettings(file));
    } catch {
      return settings;
    }
  }
}
