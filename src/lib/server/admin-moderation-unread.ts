import "server-only";

import { ListingStatus, ReviewStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listFilePendingCars } from "@/lib/server/partner-cars-store";
import { parseProfileModeration } from "@/lib/partners/profile-moderation";
import { createTtlCache } from "@/lib/server/ttl-cache";

export type AdminModerationUnread = {
  partners: number;
  partnersDirectory: number;
  partnersPrimary: number;
  listings: number;
  profiles: number;
  reviews: number;
  countryCabinets: number;
  tourCabinets: number;
  unreadTotal: number;
};

function needsPartnerAction(status: string) {
  return (
    status === "PENDING" ||
    status === "PENDING_FINAL" ||
    status === "NEEDS_CORRECTION" ||
    status === "PENDING_REMODERATION"
  );
}

const PRIMARY_PARTNER_STATUSES = new Set([
  "PENDING",
  "INVITED",
  "PENDING_FINAL",
  "NEEDS_CORRECTION",
]);

function partnerAttentionAmount(status: string, unread: number) {
  const reapply = unread || 0;
  if (needsPartnerAction(status)) return Math.max(1, reapply);
  return reapply;
}

/**
 * Directory list (Partners window) vs first-review queue (stays on Moderation).
 * Partners whose profile changes wait on the Moderation window are counted only there.
 */
async function countPartners(onModeration: Set<string>): Promise<{ directory: number; primary: number }> {
  let directory = 0;
  let primary = 0;
  const add = (id: string, status: string, unread: number) => {
    const amount = partnerAttentionAmount(status, unread);
    if (!amount) return;
    if (PRIMARY_PARTNER_STATUSES.has(status)) primary += amount;
    else if (status !== "PENDING_REMODERATION" && !onModeration.has(id)) directory += amount;
  };
  try {
    const partners = await prisma.partner.findMany({
      select: { id: true, status: true, unreadReapplyCount: true },
    });
    for (const partner of partners) add(partner.id, partner.status, partner.unreadReapplyCount || 0);
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] partners", error);
    }
  }
  try {
    const { listFilePartnerApplications } = await import("@/lib/server/partner-applications-store");
    for (const partner of await listFilePartnerApplications()) {
      add(partner.id, partner.status, partner.unreadForAdmin || 0);
    }
  } catch {
    /* ignore */
  }
  return { directory, primary };
}

async function countListings(): Promise<number> {
  const ids = new Set<string>();
  try {
    const rows = await prisma.car.findMany({
      where: {
        status: { in: [ListingStatus.PENDING, ListingStatus.PENDING_REMODERATION] },
      },
      select: { id: true },
    });
    for (const row of rows) ids.add(row.id);
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] listings", error);
    }
  }
  try {
    for (const car of await listFilePendingCars()) {
      ids.add(car.id);
    }
  } catch {
    /* ignore */
  }
  try {
    const { listPendingTourListings } = await import("@/lib/server/tour-listings-store");
    for (const row of await listPendingTourListings()) {
      ids.add(`tour:${row.id}`);
    }
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] tour listings", error);
    }
  }
  return ids.size;
}

/** Partners with profile changes waiting on the Moderation window. */
async function profilesOnModeration(): Promise<Set<string>> {
  const ids = new Set<string>();
  try {
    const rows = await prisma.partner.findMany({
      where: {
        OR: [{ status: "PENDING_REMODERATION" }, { unreadReapplyCount: { gt: 0 } }],
      },
      select: { id: true, status: true, profileModeration: true },
    });
    for (const p of rows) {
      const moderation = parseProfileModeration(p.profileModeration);
      if (moderation.pendingChanges.length || p.status === "PENDING_REMODERATION") {
        ids.add(p.id);
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] profiles", error);
    }
  }
  try {
    const { listAllProfileModerationFiles } = await import(
      "@/lib/server/partner-profile-moderation-store"
    );
    for (const row of await listAllProfileModerationFiles()) {
      if (row.moderation.pendingChanges.length) ids.add(row.partnerId);
    }
  } catch {
    /* ignore */
  }
  return ids;
}

async function countReviews(): Promise<number> {
  let cars = 0;
  let tours = 0;
  try {
    cars = await prisma.review.count({ where: { status: ReviewStatus.PENDING } });
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] reviews", error);
    }
  }
  try {
    tours = await prisma.tourReview.count({ where: { status: "PENDING" } });
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/moderation/unread] tour reviews", error);
    }
  }
  return cars + tours;
}

async function countCountryCabinets(): Promise<number> {
  try {
    const { listCountryCabinetApplications } = await import(
      "@/lib/server/partner-country-cabinets-store"
    );
    const rows = await listCountryCabinetApplications();
    return rows.filter((row) => row.status === "PENDING").length;
  } catch {
    return 0;
  }
}

async function countTourCabinets(): Promise<number> {
  try {
    const { listTourCabinetApplications } = await import(
      "@/lib/server/partner-tour-cabinets-store"
    );
    const rows = await listTourCabinetApplications();
    return rows.filter((row) => row.status === "PENDING").length;
  } catch {
    return 0;
  }
}

async function loadAdminModerationUnread(): Promise<AdminModerationUnread> {
  const profileIds = await profilesOnModeration();
  const [partnerCounts, listings, reviews, countryCabinets, tourCabinets] = await Promise.all([
    countPartners(profileIds),
    countListings(),
    countReviews(),
    countCountryCabinets(),
    countTourCabinets(),
  ]);
  const profiles = profileIds.size;
  return {
    partners: partnerCounts.directory + partnerCounts.primary,
    partnersDirectory: partnerCounts.directory,
    partnersPrimary: partnerCounts.primary,
    listings,
    profiles,
    reviews,
    countryCabinets,
    tourCabinets,
    // Reviews are reviewed on the Partners window, not on Moderation.
    unreadTotal: partnerCounts.primary + listings + profiles + countryCabinets + tourCabinets,
  };
}

const unreadCache = createTtlCache<AdminModerationUnread>(1_500);

export async function getAdminModerationUnread(): Promise<AdminModerationUnread> {
  const hit = unreadCache.get();
  if (hit) return hit;
  const value = await loadAdminModerationUnread();
  unreadCache.set(value);
  return value;
}

export function invalidateAdminModerationUnread() {
  unreadCache.clear();
}

export const EMPTY_ADMIN_MODERATION_UNREAD: AdminModerationUnread = {
  partners: 0,
  partnersDirectory: 0,
  partnersPrimary: 0,
  listings: 0,
  profiles: 0,
  reviews: 0,
  countryCabinets: 0,
  tourCabinets: 0,
  unreadTotal: 0,
};
