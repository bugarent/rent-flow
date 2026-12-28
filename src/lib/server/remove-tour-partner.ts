import "server-only";

import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { REMOVED_TOUR_PARTNER_NOTE } from "@/lib/admin/tour-partner-removal";
import { formatTourCode } from "@/lib/ids";
import { parseBusinessSectors, primaryBusinessSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings, type PartnerCompanySettings } from "@/lib/partners/company-settings";
import { clearPendingChanges, parseProfileModeration } from "@/lib/partners/profile-moderation";
import { dataRoot } from "@/lib/persistent-paths";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { mkdir, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import {
  getFilePartnerById,
  listFilePartnerApplications,
  type FilePartnerApplication,
} from "@/lib/server/partner-applications-store";
import { readCompanySettingsFile, resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { resolveProfileModeration } from "@/lib/server/partner-profile-moderation-store";

const REMOVED_NOTE = REMOVED_TOUR_PARTNER_NOTE;

function isTourPartner(settings: PartnerCompanySettings | null | undefined) {
  const sectors = parseBusinessSectors(settings?.businessSectors);
  return sectors.length > 0 && primaryBusinessSector(sectors) === "tour" && !sectors.includes("fleet");
}

function aliases(id: string) {
  const bare = id.trim().replace(/^file-partner-/, "");
  return [...new Set([id.trim(), bare, `file-partner-${bare}`].filter(Boolean))];
}

async function updateStore<T>(name: string, change: (store: T) => boolean) {
  const path = join(dataRoot(), name);
  await withStoreLock(path, async () => {
    const raw = await readFileForUpdate(path);
    if (!raw) return;
    const store = JSON.parse(raw) as T;
    if (!store || typeof store !== "object" || !change(store)) return;
    await mkdir(dataRoot(), { recursive: true });
    await writeFile(path, JSON.stringify(store, null, 2), "utf8");
  });
}

async function clearFileTraces(ids: string[]) {
  const wanted = new Set(ids.flatMap(aliases));
  const now = new Date().toISOString();
  await updateStore<{ partners?: FilePartnerApplication[] }>("partner-applications.json", (store) => {
    let changed = false;
    store.partners = (store.partners || []).map((row) => {
      if (!wanted.has(row.id)) return row;
      changed = true;
      return {
        ...row,
        status: "REJECTED",
        rejectionNote: row.rejectionNote || REMOVED_NOTE,
        sequentialNumber: null,
        unreadReapplyCount: 0,
        unreadForAdmin: 0,
        applicationMessages: (row.applicationMessages || []).map((message) => ({ ...message, readByAdmin: true })),
        updatedAt: now,
      };
    });
    return changed;
  });
  await updateStore<Record<string, unknown>>("partner-profile-moderation.json", (store) => {
    let changed = false;
    for (const id of wanted) {
      if (!store[id]) continue;
      store[id] = { ...clearPendingChanges(parseProfileModeration(store[id])), countriesEditUnlockUntil: null };
      changed = true;
    }
    return changed;
  });
  await updateStore<{ cars?: Array<{ partnerId?: string }> }>("partner-cars.json", (store) => {
    const cars = store.cars || [];
    const kept = cars.filter((car) => !wanted.has(String(car.partnerId || "")));
    if (kept.length === cars.length) return false;
    store.cars = kept;
    return true;
  });
}

async function hideTours(ids: string[], codes: string[]) {
  const { ensureTourTables } = await import("@/lib/server/tour-tables");
  await ensureTourTables();
  const owner = [
    { partnerId: { in: ids.flatMap(aliases) } },
    ...(codes.length ? [{ partnerCode: { in: codes } }] : []),
  ];
  const rows = await prisma.tourListing.findMany({ where: { OR: owner }, select: { slug: true } });
  await prisma.tourListing.updateMany({
    where: { OR: owner },
    data: { status: "HIDDEN", published: Prisma.DbNull, rejectionNote: "" },
  });

  const { allDedicatedTours } = await import("@/lib/tours/dedicated-catalog");
  const { hideTourListingByAdmin } = await import("@/lib/server/tour-listings-store");
  const stored = new Set(rows.map((row) => row.slug));
  const slugs = new Set(stored);
  for (const tour of allDedicatedTours()) {
    if (!codes.includes(tour.partnerCode) || stored.has(tour.slug)) continue;
    await hideTourListingByAdmin(tour.slug);
    slugs.add(tour.slug);
  }

  const reviews = await prisma.tourReview.findMany({
    where: {
      status: { in: ["PENDING", "PUBLISHED"] },
      OR: [...owner, ...(slugs.size ? [{ tourSlug: { in: [...slugs] } }] : [])],
    },
    select: { id: true },
  });
  const { setTourReviewStatus } = await import("@/lib/server/tour-reviews-store");
  for (const review of reviews) await setTourReviewStatus(review.id, "HIDDEN");
}

async function removeCarRows(ids: string[]) {
  const cars = await prisma.car.findMany({ where: { partnerId: { in: ids } }, select: { id: true } });
  const { clearPublicCarCache } = await import("@/lib/server/public-car-payload");
  for (const car of cars) {
    clearPublicCarCache(car.id);
    try {
      await prisma.car.delete({ where: { id: car.id } });
    } catch (error) {
      if (isDbOfflineError(error)) throw error;
      await prisma.car.update({ where: { id: car.id }, data: { status: "HIDDEN", hiddenReason: REMOVED_NOTE } });
    }
  }
}

async function closeTourCabinets(ids: string[]) {
  const { listTourCabinetApplications, updateTourCabinetApplication } = await import(
    "@/lib/server/partner-tour-cabinets-store"
  );
  const wanted = new Set(ids);
  for (const app of await listTourCabinetApplications()) {
    const mine = (app.childPartnerId && wanted.has(app.childPartnerId)) || wanted.has(app.parentPartnerId);
    if (!mine || app.status === "REJECTED" || app.status === "CANCELLED") continue;
    await updateTourCabinetApplication(app.id, {
      status: "REJECTED",
      enabled: false,
      rejectionNote: REMOVED_NOTE,
      unreadForAdmin: 0,
    });
  }
}

async function publishRemoval(ids: string[]) {
  const { retirePartnerSearchPlaces } = await import("@/lib/server/partner-search-coverage");
  for (const id of ids) {
    try {
      await retirePartnerSearchPlaces(id);
    } catch (error) {
      console.warn("[remove-tour-partner] search places", error);
    }
  }
  const { clearToursPageCache } = await import("@/lib/server/tours-page");
  const { revalidatePublishedContent } = await import("@/lib/server/revalidate-public-content");
  const { invalidateAdminModerationUnread } = await import("@/lib/server/admin-moderation-unread");
  clearToursPageCache();
  revalidatePublishedContent();
  invalidateAdminModerationUnread();
}

async function removeDbTourPartner(id: string): Promise<boolean | null> {
  const partner = await prisma.partner.findUnique({ where: { id } });
  if (!partner) return null;
  const settings = await resolveCompanySettings(partner);
  if (!isTourPartner(settings)) return false;

  const family = [{ row: partner, settings }];
  const children = await prisma.partner.findMany({ where: { parentPartnerId: id } });
  for (const child of children) {
    const childSettings = await resolveCompanySettings(child);
    if (isTourPartner(childSettings)) family.push({ row: child, settings: childSettings });
  }
  if (settings.multiSectorGroupId) {
    const siblings = await prisma.partner.findMany({
      where: { id: { not: id }, email: partner.email, status: { not: "REJECTED" } },
    });
    for (const sibling of siblings) {
      if (family.some((item) => item.row.id === sibling.id)) continue;
      const siblingSettings = parseCompanySettings(sibling.companySettings);
      if (siblingSettings.multiSectorGroupId === settings.multiSectorGroupId && isTourPartner(siblingSettings)) {
        family.push({ row: sibling, settings: siblingSettings });
      }
    }
  }

  const ids = family.map((item) => item.row.id);
  const codes = family.map((item) => formatTourCode(item.settings.tourSequentialNumber) || "").filter(Boolean);
  const fileTwins = (await listFilePartnerApplications()).filter((row) => {
    const twin = parseCompanySettings(row.companySettings);
    return ids.includes(row.id) || (isTourPartner(twin) && codes.includes(formatTourCode(twin.tourSequentialNumber) || "-"));
  });

  await hideTours(ids, codes);
  await removeCarRows(ids);
  await clearFileTraces([...ids, ...fileTwins.map((row) => row.id)]);
  await closeTourCabinets(ids);

  for (const { row } of family) {
    const moderation = await resolveProfileModeration(row);
    await prisma.partner.update({
      where: { id: row.id },
      data: {
        status: "REJECTED",
        rejectionNote: row.rejectionNote || REMOVED_NOTE,
        sequentialNumber: null,
        unreadReapplyCount: 0,
        inviteToken: null,
        inviteTokenExpiresAt: null,
        telegramChatId: null,
        telegramVerifiedAt: null,
        profileModeration: { ...clearPendingChanges(moderation), countriesEditUnlockUntil: null } as unknown as Prisma.InputJsonValue,
      },
    });
    await prisma.partnerAirport.deleteMany({ where: { partnerId: row.id } });
    if (row.userId) {
      const otherActive = await prisma.partner.count({
        where: {
          id: { notIn: ids },
          email: { equals: row.email, mode: "insensitive" },
          status: { in: ["APPROVED", "PENDING_REMODERATION"] },
        },
      });
      if (!otherActive) {
        await prisma.user.update({ where: { id: row.userId }, data: { status: "SUSPENDED" } });
      }
    }
  }
  await publishRemoval(ids);
  return true;
}

async function removeFileTourPartner(id: string): Promise<boolean> {
  const file = await getFilePartnerById(id);
  if (!file) return false;
  const settings = parseCompanySettings(file.companySettings ?? (await readCompanySettingsFile(id)));
  if (!isTourPartner(settings)) return false;
  const code = formatTourCode(settings.tourSequentialNumber);
  try {
    await hideTours([id], code ? [code] : []);
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  await clearFileTraces([id]);
  await closeTourCabinets([id]);
  await publishRemoval([id]);
  return true;
}

/**
 * Moderation delete for a tour partner: its tours, reviews and cabinet access go away,
 * and the application stays only in the rejected requests list.
 * Returns false for any other partner, so the caller keeps its usual delete.
 */
export async function removeTourPartnerFromModeration(id: string): Promise<boolean> {
  let inDb = false;
  try {
    inDb = Boolean(await prisma.partner.findUnique({ where: { id }, select: { id: true } }));
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  if (inDb) return Boolean(await removeDbTourPartner(id));
  return removeFileTourPartner(id);
}
