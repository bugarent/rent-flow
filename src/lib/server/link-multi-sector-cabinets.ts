import "server-only";

import type { Partner, Prisma } from "@prisma/client";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { isTourOnlySector, partnerHasSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings, type PartnerCompanySettings } from "@/lib/partners/company-settings";
import { prisma } from "@/lib/prisma";
import { nextPartnerSequentialNumber, nextTourSequentialNumber, PORTAL_ID_START } from "@/lib/sequential-ids";
import { resolveCompanySettings, writeCompanySettingsFile } from "@/lib/server/partner-company-settings-store";
import { forgetPartnerIdentity } from "@/lib/server/partner-identity-cache";
import {
  getTourCabinetForParent,
  linkApprovedTourCabinet,
  updateTourCabinetApplication,
} from "@/lib/server/partner-tour-cabinets-store";

type Member = { row: Partner; settings: PartnerCompanySettings };

async function member(row: Partner): Promise<Member> {
  return { row, settings: await resolveCompanySettings(row) };
}

async function saveSettings(row: Partner, settings: PartnerCompanySettings) {
  await prisma.partner.update({
    where: { id: row.id },
    data: { companySettings: settings as unknown as Prisma.InputJsonValue },
  });
  await writeCompanySettingsFile(row.id, settings).catch(() => undefined);
}

/** Tour-only rows keep exactly one TOUR number and no car PRT number. */
export async function ensureTourOnlyNumbers(partnerId: string): Promise<void> {
  const row = await prisma.partner.findUnique({ where: { id: partnerId } });
  if (!row) return;
  const settings = await resolveCompanySettings(row);
  if (!isTourOnlySector(settings.businessSectors)) return;
  if (row.sequentialNumber != null) {
    await prisma.partner.update({ where: { id: row.id }, data: { sequentialNumber: null } });
  }
  if (!settings.tourSequentialNumber) {
    await saveSettings(row, { ...settings, tourSequentialNumber: await nextTourSequentialNumber() });
  }
}

async function groupMembers(start: Member): Promise<Member[]> {
  const groupId = start.settings.multiSectorGroupId;
  if (!groupId) return [];
  const rows = await prisma.partner.findMany({
    where: {
      OR: [
        { email: { equals: start.row.email, mode: "insensitive" } },
        { companySettings: { path: ["multiSectorGroupId"], equals: groupId } },
      ],
    },
  });
  const members: Member[] = [];
  for (const row of rows) {
    const next = row.id === start.row.id ? start : await member(row);
    if (next.settings.multiSectorGroupId === groupId) members.push(next);
  }
  return members;
}

/**
 * Both halves of a fleet + tour application are approved: the car cabinet owns the login,
 * and the tour cabinet becomes its switchable child. Each keeps its own partner number.
 * Returns the car cabinet id when the pair is linked.
 */
export async function linkMultiSectorCabinets(partnerId: string): Promise<string | null> {
  const row = await prisma.partner.findUnique({ where: { id: partnerId } });
  if (!row) return null;
  const start = await member(row);
  if (!start.settings.multiSectorGroupId) return null;

  const members = await groupMembers(start);
  const fleet = members.find(
    (m) => !m.row.parentPartnerId && partnerHasSector(m.settings.businessSectors, "fleet") && partnerCanAccessPortal(m.row.status),
  );
  if (!fleet) return null;
  const tour = members.find(
    (m) =>
      isTourOnlySector(m.settings.businessSectors) &&
      partnerCanAccessPortal(m.row.status) &&
      (!m.row.parentPartnerId || m.row.parentPartnerId === fleet.row.id),
  );
  if (!tour) return null;

  const userId = fleet.row.userId || tour.row.userId;
  if (!userId) return null;
  if (fleet.row.userId && tour.row.userId && fleet.row.userId !== tour.row.userId) return null;

  const current = await getTourCabinetForParent(fleet.row.id);
  if (current?.status === "APPROVED" && current.childPartnerId && current.childPartnerId !== tour.row.id) {
    return null;
  }

  const fleetSeq =
    fleet.row.sequentialNumber != null && fleet.row.sequentialNumber >= PORTAL_ID_START
      ? fleet.row.sequentialNumber
      : await nextPartnerSequentialNumber();

  if (
    tour.row.userId ||
    tour.row.parentPartnerId !== fleet.row.id ||
    tour.row.sequentialNumber != null ||
    fleet.row.userId !== userId ||
    fleet.row.sequentialNumber !== fleetSeq
  ) {
    await prisma.$transaction([
      prisma.partner.update({
        where: { id: tour.row.id },
        data: { userId: null, parentPartnerId: fleet.row.id, sequentialNumber: null },
      }),
      prisma.partner.update({
        where: { id: fleet.row.id },
        data: { userId, sequentialNumber: fleetSeq },
      }),
    ]);
    forgetPartnerIdentity(userId);
  }

  if (!tour.settings.tourSequentialNumber) {
    await saveSettings(tour.row, { ...tour.settings, tourSequentialNumber: await nextTourSequentialNumber() });
  }

  if (!(current?.status === "APPROVED" && current.childPartnerId === tour.row.id)) {
    await linkApprovedTourCabinet({
      parentPartnerId: fleet.row.id,
      parentEmail: fleet.row.email,
      parentCompanyName: fleet.row.companyName,
      childPartnerId: tour.row.id,
    });
  }
  return fleet.row.id;
}

/**
 * The car half of a fleet + tour application is closing. Hand the login to the tour half
 * so that cabinet stays open on its own. Returns true when the login moved.
 */
export async function releaseMultiSectorTourCabinet(fleetPartnerId: string): Promise<boolean> {
  const fleetRow = await prisma.partner.findUnique({ where: { id: fleetPartnerId } });
  if (!fleetRow?.userId) return false;
  const fleet = await member(fleetRow);
  const groupId = fleet.settings.multiSectorGroupId;
  if (!groupId) return false;

  const children = await prisma.partner.findMany({ where: { parentPartnerId: fleetRow.id } });
  for (const child of children) {
    if (!partnerCanAccessPortal(child.status)) continue;
    const settings = await resolveCompanySettings(child);
    if (settings.multiSectorGroupId !== groupId || !isTourOnlySector(settings.businessSectors)) continue;
    const userId = fleetRow.userId;
    await prisma.$transaction([
      prisma.partner.update({ where: { id: fleetRow.id }, data: { userId: null } }),
      prisma.partner.update({ where: { id: child.id }, data: { parentPartnerId: null, userId } }),
    ]);
    forgetPartnerIdentity(userId);
    const link = await getTourCabinetForParent(fleetRow.id);
    if (link?.childPartnerId === child.id) {
      await updateTourCabinetApplication(link.id, {
        status: "CANCELLED",
        enabled: false,
        childPartnerId: null,
        unreadForAdmin: 0,
      });
    }
    return true;
  }
  return false;
}

/** Runs after an approval or a login; never blocks either. */
export async function settlePartnerSectorCabinets(partner: {
  id: string;
  companySettings?: unknown;
  sequentialNumber?: number | null;
}): Promise<string | null> {
  try {
    const settings = parseCompanySettings(partner.companySettings);
    if (isTourOnlySector(settings.businessSectors) && (partner.sequentialNumber != null || !settings.tourSequentialNumber)) {
      await ensureTourOnlyNumbers(partner.id);
    }
    if (!settings.multiSectorGroupId) return null;
    return await linkMultiSectorCabinets(partner.id);
  } catch (error) {
    console.warn("[link-multi-sector-cabinets]", partner.id, error);
    return null;
  }
}
