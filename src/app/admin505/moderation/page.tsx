import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ADMIN_BASE } from "@/lib/routes";
import { ListingStatus } from "@prisma/client";
import { prisma, reopenDbCircuit } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth/guards";
import { dbOfflineMessage, isDbOfflineError, shortPrismaError } from "@/lib/server/db-errors";
import {
  ModerationHub,
  type ModerationCarView,
  type ModerationProfileView,
  type ModerationTourListingView,
} from "@/components/admin/moderation-hub";
import { AdminLoading } from "@/components/admin/admin-page-heading";
import { formatPartnerCode } from "@/lib/ids";
import { parseProfileModeration } from "@/lib/partners/profile-moderation";
import { resolveProfileModeration } from "@/lib/server/partner-profile-moderation-store";
import { listFilePendingCars } from "@/lib/server/partner-cars-store";
import { listDeliveryLocations } from "@/lib/server/delivery-locations";
import { bodyTypeFromCarDescription, countriesFromCarDescription } from "@/lib/cars/listing-meta";
import {
  loadAdminPartnerRows,
  filterDirectoryPartners,
} from "@/lib/server/admin-partner-rows";
import {
  EMPTY_ADMIN_MODERATION_UNREAD,
  getAdminModerationUnread,
} from "@/lib/server/admin-moderation-unread";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import type { ModerationListingSector } from "@/components/admin/moderation-hub";

export const dynamic = "force-dynamic";

function registrationEmail(
  partner: { email?: string | null; user?: { email?: string | null } | null } | undefined,
): string {
  return (partner?.user?.email || partner?.email || "").trim();
}

async function loadCars(): Promise<{
  cars: ModerationCarView[];
  dbOffline: boolean;
  queryError: string;
}> {
  try {
    const [rows, fileCars] = await Promise.all([
      prisma.car.findMany({
        where: {
          status: {
            in: [ListingStatus.PENDING, ListingStatus.PENDING_REMODERATION],
          },
        },
        orderBy: { updatedAt: "desc" },
      }),
      listFilePendingCars(),
    ]);

    const carIds = rows.map((c) => c.id);
    const partnerIds = [
      ...new Set(
        [...rows.map((c) => c.partnerId), ...fileCars.map((c) => c.partnerId)].filter(Boolean),
      ),
    ];

    const [photos, passports, partners] = await Promise.all([
      carIds.length
        ? prisma.carPhoto.findMany({
            where: { carId: { in: carIds } },
            orderBy: { sortOrder: "asc" },
            select: { id: true, carId: true, url: true },
          })
        : Promise.resolve([]),
      carIds.length
        ? prisma.carPassport.findMany({
            where: { carId: { in: carIds } },
            select: { carId: true, frontUrl: true, backUrl: true },
          })
        : Promise.resolve([]),
      partnerIds.length
        ? prisma.partner.findMany({
            where: { id: { in: partnerIds } },
            select: {
              id: true,
              companyName: true,
              email: true,
              companySettings: true,
              user: { select: { email: true } },
            },
          })
        : Promise.resolve([]),
    ]);
    const locations = await listDeliveryLocations({ activeOnly: false });
    const isoByLocationId = new Map(locations.map((loc) => [loc.id, loc.countryIso2]));

    const photosByCar = new Map<string, Array<{ id: string; url: string }>>();
    for (const photo of photos) {
      const list = photosByCar.get(photo.carId) ?? [];
      list.push({ id: photo.id, url: photo.url });
      photosByCar.set(photo.carId, list);
    }
    const passportByCar = new Map(passports.map((p) => [p.carId, p]));
    const partnerById = new Map(partners.map((p) => [p.id, p]));
    const sectorForPartner = (partnerId: string): ModerationListingSector => {
      const partner = partnerById.get(partnerId);
      if (!partner) return "fleet";
      return primaryBusinessSector(
        parseCompanySettings(partner.companySettings).businessSectors,
      );
    };

    const prismaCars: ModerationCarView[] = rows.map((car) => {
      const passport = passportByCar.get(car.id);
      return {
        id: car.id,
        status: car.status,
        make: car.make,
        model: car.model,
        year: car.year,
        hiddenReason: car.hiddenReason,
        partnerId: car.partnerId,
        partnerName: partnerById.get(car.partnerId)?.companyName ?? "—",
        partnerEmail: registrationEmail(partnerById.get(car.partnerId)),
        photos: photosByCar.get(car.id) ?? [],
        passportFrontUrl: passport?.frontUrl ?? null,
        passportBackUrl: passport?.backUrl ?? null,
        country: countriesFromCarDescription(car.description),
        bodyType: bodyTypeFromCarDescription(car.description),
        updatedAt: car.updatedAt.toISOString(),
        listingSector: sectorForPartner(car.partnerId),
      };
    });
    const seen = new Set(prismaCars.map((c) => c.id));
    const merged = [
      ...prismaCars,
      ...fileCars
        .filter((car) => !seen.has(car.id))
        .map((car) => {
          return {
            id: car.id,
            status: car.status,
            make: car.make,
            model: car.model,
            year: car.year,
            hiddenReason: car.hiddenReason ?? null,
            partnerId: car.partnerId,
            partnerName: car.partnerName ?? "—",
            partnerEmail:
              registrationEmail(partnerById.get(car.partnerId)) || (car.partnerEmail || "").trim(),
            photos: car.photos.map((url, index) => ({ id: `${car.id}-photo-${index}`, url })),
            passportFrontUrl: car.passportFrontUrl ?? null,
            passportBackUrl: car.passportBackUrl ?? null,
            country: countriesFromCarDescription(
              car.description,
              (car.deliveryPrices || []).map((row) => isoByLocationId.get(row.deliveryLocationId) || ""),
            ),
            bodyType: bodyTypeFromCarDescription(car.description),
            updatedAt: car.updatedAt,
            listingSector: sectorForPartner(car.partnerId),
          };
        }),
    ];

    return {
      cars: merged,
      dbOffline: false,
      queryError: "",
    };
  } catch (error) {
    console.error("[admin/moderation listings]", error);
    const dbOffline = isDbOfflineError(error);
    const fileCars = await listFilePendingCars();
    let isoByLocationId = new Map<string, string>();
    try {
      const locations = await listDeliveryLocations({ activeOnly: false });
      isoByLocationId = new Map(locations.map((loc) => [loc.id, loc.countryIso2]));
    } catch {
      isoByLocationId = new Map();
    }
    return {
      cars: fileCars.map((car) => {
        return {
          id: car.id,
          status: car.status,
          make: car.make,
          model: car.model,
          year: car.year,
          hiddenReason: car.hiddenReason ?? null,
          partnerId: car.partnerId,
          partnerName: car.partnerName ?? "—",
          partnerEmail: (car.partnerEmail || "").trim(),
          photos: car.photos.map((url, index) => ({ id: `${car.id}-photo-${index}`, url })),
          passportFrontUrl: car.passportFrontUrl ?? null,
          passportBackUrl: car.passportBackUrl ?? null,
          country: countriesFromCarDescription(
            car.description,
            (car.deliveryPrices || []).map((row) => isoByLocationId.get(row.deliveryLocationId) || ""),
          ),
          bodyType: bodyTypeFromCarDescription(car.description),
          updatedAt: car.updatedAt,
          listingSector: "fleet" as const,
        };
      }),
      dbOffline,
      queryError: dbOffline ? dbOfflineMessage("Car moderation") : shortPrismaError(error),
    };
  }
}

async function loadPendingTourListings(): Promise<ModerationTourListingView[]> {
  try {
    const { listPendingTourListings } = await import("@/lib/server/tour-listings-store");
    const rows = await listPendingTourListings();
    const partnerIds = [...new Set(rows.map((row) => row.partnerId).filter(Boolean))];
    const partners = partnerIds.length
      ? await prisma.partner.findMany({
          where: { id: { in: partnerIds } },
          select: { id: true, companyName: true },
        })
      : [];
    const partnerById = new Map(partners.map((partner) => [partner.id, partner.companyName || partner.id]));
    return rows.map((row) => {
      const images = Array.isArray(row.imageUrls) ? row.imageUrls.map((item) => String(item || "").trim()).filter(Boolean) : [];
      return {
        id: row.id,
        slug: row.slug,
        status: row.status,
        title: row.title,
        locationName: row.locationName,
        countryName: row.countryName,
        priceEur: Number(row.priceEur) || 0,
        partnerId: row.partnerId,
        partnerName: partnerById.get(row.partnerId) || row.partnerCode || row.partnerId,
        partnerCode: row.partnerCode,
        imageUrl: images[0] || "",
        summary: row.summary,
      };
    });
  } catch (error) {
    console.warn("[admin/moderation tour listings]", error);
    return [];
  }
}

async function loadProfiles(): Promise<{
  profiles: ModerationProfileView[];
  dbOffline: boolean;
  queryError: string;
}> {
  const byId = new Map<string, ModerationProfileView>();
  let dbOffline = false;
  let queryError = "";

  try {
    const rows = await prisma.partner.findMany({
      where: {
        OR: [
          { status: "PENDING_REMODERATION" },
          { unreadReapplyCount: { gt: 0 } },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 80,
      select: {
        id: true,
        companyName: true,
        status: true,
        sequentialNumber: true,
        email: true,
        phone: true,
        unreadReapplyCount: true,
        profileModeration: true,
        updatedAt: true,
      },
    });

    for (const p of rows) {
      let moderation = parseProfileModeration(p.profileModeration);
      try {
        moderation = await resolveProfileModeration(p as { id: string; profileModeration?: unknown });
      } catch {
        /* use parsed */
      }
      if (!moderation.pendingChanges.length && p.status !== "PENDING_REMODERATION") continue;
      const latest = moderation.pendingChanges[0];
      byId.set(p.id, {
        id: p.id,
        companyName: p.companyName,
        status: p.status,
        partnerCode: formatPartnerCode(p.sequentialNumber),
        email: p.email,
        phone: p.phone,
        unreadCount: moderation.unreadCount || p.unreadReapplyCount || 0,
        summary: latest?.summary || "Profile awaiting review",
        changedAt: latest?.at || p.updatedAt?.toISOString?.() || null,
        changes: latest?.changes || [],
      });
    }
  } catch (error) {
    console.error("[admin/moderation profiles]", error);
    dbOffline = isDbOfflineError(error);
    queryError = dbOffline ? dbOfflineMessage("Partner") : shortPrismaError(error);
  }

  // Always merge file-store queue (used when Postgres is offline / local partner)
  try {
    const { listAllProfileModerationFiles } = await import(
      "@/lib/server/partner-profile-moderation-store"
    );
    const { readCompanySettingsFile } = await import("@/lib/server/partner-company-settings-store");
    const { loadLocalPartner } = await import("@/lib/auth/local-partner-store");
    const fileRows = await listAllProfileModerationFiles();
    const local = loadLocalPartner();

    for (const row of fileRows) {
      if (byId.has(row.partnerId)) {
        const existing = byId.get(row.partnerId)!;
        if (!existing.changes.length && row.moderation.pendingChanges[0]) {
          const latest = row.moderation.pendingChanges[0];
          byId.set(row.partnerId, {
            ...existing,
            unreadCount: Math.max(existing.unreadCount, row.moderation.unreadCount),
            summary: latest.summary,
            changedAt: latest.at,
            changes: latest.changes,
          });
        }
        continue;
      }
      if (!row.moderation.pendingChanges.length) continue;
      const latest = row.moderation.pendingChanges[0];
      const settings = await readCompanySettingsFile(row.partnerId);
      const email = settings?.email || local?.email || "";
      const { ensureFilePartnerSequentialNumber } = await import(
        "@/lib/server/ensure-file-partner-code"
      );
      const sequentialNumber = await ensureFilePartnerSequentialNumber({
        partnerId: row.partnerId,
        email,
      });
      byId.set(row.partnerId, {
        id: row.partnerId,
        companyName:
          settings?.title ||
          settings?.legalName ||
          (row.partnerId === local?.id ? local.companyName : null) ||
          row.partnerId,
        status: "PENDING_REMODERATION",
        partnerCode: formatPartnerCode(sequentialNumber),
        email: email || "—",
        phone: settings?.primaryPhone || "—",
        unreadCount: row.moderation.unreadCount || row.moderation.pendingChanges.length,
        summary: latest.summary || "Profile awaiting review",
        changedAt: latest.at,
        changes: latest.changes || [],
      });
    }
  } catch (fileError) {
    console.warn("[admin/moderation profiles] file store", fileError);
  }

  const profiles = [...byId.values()].sort((a, b) =>
    String(b.changedAt || "").localeCompare(String(a.changedAt || "")),
  );

  return { profiles, dbOffline, queryError };
}

export default async function AdminModerationPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; partnerTab?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = String(sp.tab || "").trim().toLowerCase();
  const partnerTab = String(sp.partnerTab || "").trim().toLowerCase();
  if (tab === "partners" || (!tab && partnerTab && partnerTab !== "primary")) {
    const qs = partnerTab ? `?partnerTab=${encodeURIComponent(partnerTab)}` : "";
    redirect(`${ADMIN_BASE}/partners${qs}`);
  }
  if (tab === "reviews") {
    redirect(`${ADMIN_BASE}/partners?section=reviews&reviewKind=cars`);
  }
  reopenDbCircuit();
  const [listings, tourListings, profileData, partnerRows, moderationUnread] = await Promise.all([
    loadCars(),
    loadPendingTourListings(),
    loadProfiles(),
    loadAdminPartnerRows(),
    getAdminModerationUnread().catch(() => EMPTY_ADMIN_MODERATION_UNREAD),
  ]);
  const directoryPartners = filterDirectoryPartners(partnerRows.partners);

  // Land on the queue that actually has pending items. The default Profile
  // window is otherwise empty while the yellow Listings badge shows a count.
  if (!tab) {
    const profilePending =
      profileData.profiles.length > 0 ||
      moderationUnread.partnersPrimary > 0 ||
      moderationUnread.countryCabinets > 0 ||
      moderationUnread.tourCabinets > 0 ||
      directoryPartners.some((p) =>
        ["PENDING", "INVITED", "PENDING_FINAL", "NEEDS_CORRECTION"].includes(p.status),
      );
    const fleetPending = listings.cars.some((car) => car.listingSector !== "tour");
    const tourPending =
      tourListings.length > 0 || listings.cars.some((car) => car.listingSector === "tour");
    if (!profilePending && (fleetPending || tourPending)) {
      const sector = !fleetPending && tourPending ? "&listingSector=tour" : "";
      redirect(`${ADMIN_BASE}/moderation?tab=listings${sector}`);
    }
  }

  return (
    <Suspense fallback={<AdminLoading className="mx-auto max-w-6xl px-4 py-10 text-sm text-slate-500" />}>
      <ModerationHub
        partners={directoryPartners}
        partnersError={partnerRows.queryError}
        partnersDbOffline={partnerRows.dbOffline}
        cars={listings.cars}
        tourListings={tourListings}
        profiles={profileData.profiles}
        listingsError={listings.queryError}
        profilesError={profileData.queryError}
        listingsDbOffline={listings.dbOffline}
        profilesDbOffline={profileData.dbOffline}
        initialCountryPendingCount={moderationUnread.countryCabinets}
        initialTourPendingCount={moderationUnread.tourCabinets}
      />
    </Suspense>
  );
}
