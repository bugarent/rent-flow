import "server-only";

import { prisma, reopenDbCircuit } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { buildTourPartnerLinks, type TourLinkPartner, type TourLinkPartnerInput } from "@/lib/admin/tour-partner-links";
import { countriesFromCarDescription } from "@/lib/cars/listing-meta";
import { isTourCarDescription } from "@/lib/tours/tour-car-listing";
import { listFileCars } from "@/lib/server/partner-cars-store";
import { listFilePartnerApplications } from "@/lib/server/partner-applications-store";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { ensureTourListingNumbers } from "@/lib/server/tour-listing-numbers";
import { REMOVED_TOUR_PARTNER_NOTE } from "@/lib/admin/tour-partner-removal";

export type AdminTourRow = {
  id: string;
  /** 4-digit listing number, starting at 1000. */
  listingNumber: string;
  title: string;
  status: string;
  priceEur: number;
  partnerName: string;
  partnerId: string;
  /** Tour partner number, e.g. TOUR-1112. */
  partnerCode: string;
  /** Car partner number, shown under the tour number when this login has both. */
  fleetPartnerCode: string;
  partnerDetailId: string;
  /** Tour partner row opened from the TOUR number. */
  tourPartnerDetailId: string;
  /** Car partner row opened from the PRT number. */
  fleetPartnerDetailId: string;
  location: string;
  photoUrl: string;
  source: "car" | "tour";
  updatedAt: string;
};

function storedTourCode(value: string | null | undefined): string {
  const code = String(value || "").trim().toUpperCase();
  return code.startsWith("TOUR-") ? code : "";
}

function codesForListing(partner: TourLinkPartner | undefined, storedCode: string | null | undefined) {
  const tourCode = partner?.tourCode || storedTourCode(storedCode);
  const fleetCode = tourCode ? partner?.fleetCode || "" : "";
  return {
    partnerCode: tourCode,
    tourPartnerDetailId: partner?.tourDetailId || "",
    fleetPartnerCode: fleetCode,
    fleetPartnerDetailId: fleetCode ? partner?.fleetDetailId || "" : "",
  };
}

function asImageList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

export async function loadTourPartnerLinks() {
  const inputs = new Map<string, TourLinkPartnerInput>();
  try {
    const rows = await prisma.partner.findMany({
      select: {
        id: true,
        companyName: true,
        sequentialNumber: true,
        parentPartnerId: true,
        status: true,
        companySettings: true,
      },
    });
    for (const row of rows) inputs.set(row.id, row);
  } catch (error) {
    console.warn("[admin/tours] partners", error);
  }
  try {
    const filePartners = await listFilePartnerApplications();
    for (const row of filePartners) {
      if (!inputs.has(row.id)) inputs.set(row.id, row);
    }
  } catch (error) {
    console.warn("[admin/tours] file partners", error);
  }
  return buildTourPartnerLinks([...inputs.values()]);
}

/** Car-table ids that are tours, so the admin cars list can leave them out. */
export async function listAdminTourCarIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  reopenDbCircuit();
  try {
    const cars = await listFileCars();
    for (const car of cars) {
      if (isTourCarDescription(car.description)) ids.add(car.id);
    }
  } catch (error) {
    console.warn("[admin/tours] file cars", error);
  }
  try {
    const rows = await prisma.car.findMany({
      select: { id: true, description: true },
    });
    for (const row of rows) {
      if (isTourCarDescription(row.description)) ids.add(row.id);
    }
  } catch (error) {
    console.warn("[admin/tours] prisma cars", error);
  }
  return ids;
}

type PendingTour = Omit<AdminTourRow, "listingNumber"> & { keys: string[]; createdAt: string };

/** Tour listings for the admin Tours window, oldest first so numbers stay stable. */
export async function loadAdminTourRows(): Promise<{ tours: AdminTourRow[]; dbOffline: boolean }> {
  reopenDbCircuit();
  const partners = await loadTourPartnerLinks();
  const pending: PendingTour[] = [];
  const claimed = new Set<string>();
  let dbOffline = false;

  try {
    await ensureTourTables();
    const listings = await prisma.tourListing.findMany({ orderBy: { createdAt: "asc" } });
    for (const row of listings) {
      claimed.add(row.id);
      claimed.add(row.slug);
      if (row.status === "HIDDEN") continue;
      const partner = partners.resolve(row.partnerId, row.partnerCode);
      pending.push({
        id: row.id,
        title: row.title,
        status: row.status,
        priceEur: Number(row.priceEur) || 0,
        partnerName: partner?.name || row.partnerCode || row.partnerId,
        partnerId: row.partnerId,
        ...codesForListing(partner, row.partnerCode),
        partnerDetailId: partner?.id || row.partnerId,
        location: [row.locationName, row.countryName].filter(Boolean).join(", ") || "—",
        photoUrl: asImageList(row.imageUrls)[0] || "",
        source: "tour",
        updatedAt: row.updatedAt.toISOString(),
        keys: [row.id, row.slug],
        createdAt: row.createdAt.toISOString(),
      });
    }
  } catch (error) {
    if (isDbOfflineError(error)) dbOffline = true;
    console.warn("[admin/tours] tour listings", error);
  }

  const seenCars = new Set<string>();
  try {
    const fileCars = await listFileCars();
    for (const car of fileCars) {
      if (!isTourCarDescription(car.description) || claimed.has(car.id) || seenCars.has(car.id)) continue;
      seenCars.add(car.id);
      const partner = partners.resolve(car.partnerId);
      pending.push({
        id: car.id,
        title: car.title || "Tour",
        status: car.status,
        priceEur: Number(car.dailyRateEur) || 0,
        partnerName: partner?.name || car.partnerName || car.partnerId,
        partnerId: car.partnerId,
        ...codesForListing(partner, ""),
        partnerDetailId: partner?.id || car.partnerId,
        location: countriesFromCarDescription(car.description),
        photoUrl: car.photos?.[0] || "",
        source: "car",
        updatedAt: car.updatedAt,
        keys: [car.id],
        createdAt: car.createdAt || car.updatedAt,
      });
    }
  } catch (error) {
    console.warn("[admin/tours] file tour cars", error);
  }

  try {
    const cars = await prisma.car.findMany({
      orderBy: { createdAt: "asc" },
      include: { photos: { orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
    });
    for (const car of cars) {
      if (!isTourCarDescription(car.description) || claimed.has(car.id) || seenCars.has(car.id)) continue;
      if (car.status === "HIDDEN" && car.hiddenReason === REMOVED_TOUR_PARTNER_NOTE) continue;
      seenCars.add(car.id);
      const partner = partners.resolve(car.partnerId);
      pending.push({
        id: car.id,
        title: car.title || "Tour",
        status: String(car.status),
        priceEur: Number(car.dailyRateEur) || 0,
        partnerName: partner?.name || car.partnerId,
        partnerId: car.partnerId,
        ...codesForListing(partner, ""),
        partnerDetailId: partner?.id || car.partnerId,
        location: countriesFromCarDescription(car.description),
        photoUrl: car.photos[0]?.url || "",
        source: "car",
        updatedAt: car.updatedAt.toISOString(),
        keys: [car.id],
        createdAt: car.createdAt.toISOString(),
      });
    }
  } catch (error) {
    if (isDbOfflineError(error)) dbOffline = true;
    console.warn("[admin/tours] prisma tour cars", error);
  }

  pending.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id));
  const numbers = await ensureTourListingNumbers(pending.map((row) => row.keys));
  const tours = pending
    .map((row) => {
      const n = row.keys.map((key) => numbers[key]).find((value) => Number.isInteger(value));
      const { keys: _keys, createdAt: _createdAt, ...rest } = row;
      void _keys;
      void _createdAt;
      return { ...rest, listingNumber: n ? String(n) : "—" };
    })
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return { tours, dbOffline };
}
