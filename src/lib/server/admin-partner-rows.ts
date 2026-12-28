import { prisma, reopenDbCircuit } from "@/lib/prisma";
import { partnerDisplayName, partnerStatusLabel, formatPartnerCode, parseIso2List } from "@/lib/partner";
import { formatTourCode } from "@/lib/ids";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { dbOfflineMessage, isDbOfflineError, shortPrismaError } from "@/lib/server/db-errors";
import { listFilePartnerApplications } from "@/lib/server/partner-applications-store";
import { listFileCarsForPartner } from "@/lib/server/partner-cars-store";
import { TEST_PARTNER_EMAIL, LOCAL_PARTNER_ID } from "@/lib/auth/local-partner-store";
import { listedPartnerPhones } from "@/lib/partners/partner-phones";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import {
  effectiveBusinessSectors,
  type PartnerBusinessSector,
} from "@/lib/partners/business-sectors";

function isSeedTestPartner(row: { id: string; email: string; displayName: string }) {
  const email = row.email.trim().toLowerCase();
  if (email === TEST_PARTNER_EMAIL) return true;
  if (row.id === LOCAL_PARTNER_ID || row.id === "file-partner-local-partner") return true;
  return row.displayName.trim() === "Test Fleet Partner" && email === TEST_PARTNER_EMAIL;
}

export type AdminPartnerRow = {
  id: string;
  displayName: string;
  kind: "COMPANY" | "PRIVATE";
  status: string;
  statusLabel: string;
  sequentialNumber: number | null;
  partnerCode: string | null;
  tourCode: string | null;
  businessSectors: PartnerBusinessSector[];
  personalId: string;
  fleetSize: number;
  carCount: number;
  /** Active published tours. Set only for tour-only partners. */
  tourCount?: number;
  email: string;
  phone: string;
  secondaryPhone: string;
  country: string;
  /** Operating countries (ISO2) for the per-country summary. */
  countryIso2s: string[];
  hasUser: boolean;
  unreadReapplyCount: number;
  unreadForAdmin: number;
  updatedAt: string;
  source?: "db" | "file";
  /** Partner linked and verified the Telegram bot. Unknown (undefined) for file-only rows. */
  telegramActive?: boolean;
  /** Lower-case names, email, phones and codes for the admin search box. */
  searchText: string;
  /** Country-cabinet child of another partner (same PRT / login). */
  parentPartnerId?: string | null;
  isCountryCabinet?: boolean;
};

function partnerSearchText(parts: Array<string | null | undefined>): string {
  return [...new Set(parts.map((part) => String(part || "").trim().toLowerCase()).filter(Boolean))].join(" ");
}

export const PRIMARY_PARTNER_STATUSES = new Set([
  "PENDING",
  "INVITED",
  "PENDING_FINAL",
  "NEEDS_CORRECTION",
]);

export const PENDING_PARTNER_STATUSES = new Set([
  ...PRIMARY_PARTNER_STATUSES,
  "PENDING_REMODERATION",
]);

export const ACTIVE_PARTNER_STATUSES = new Set(["APPROVED", "SUSPENDED"]);

function countryNames(iso2s: unknown): string {
  const names = parseIso2List(iso2s)
    .map((iso2) => worldCountryName(iso2))
    .filter(Boolean);
  return [...new Set(names)].join(", ") || "—";
}

function needsAdminAction(status: string) {
  return (
    status === "PENDING" ||
    status === "PENDING_FINAL" ||
    status === "NEEDS_CORRECTION" ||
    status === "PENDING_REMODERATION"
  );
}

/** Full partner list for admin (DB + local applications + pending profile files). */
export async function loadAdminPartnerRows(): Promise<{
  partners: AdminPartnerRow[];
  dbOffline: boolean;
  queryError: string;
}> {
  let initialPartners: AdminPartnerRow[] = [];
  let dbOffline = false;
  let queryError = "";
  const dbCarRefs = new Map<string, { userId: string | null; carIds: string[] }>();

  reopenDbCircuit();
  try {
    const partners = await prisma.partner.findMany({
      include: {
        user: true,
        cars: { select: { id: true } },
        _count: {
          select: {
            cars: true,
            locations: true,
            reviews: true,
          },
        },
      },
      orderBy: [{ sequentialNumber: "desc" }, { createdAt: "desc" }],
    });

    for (const p of partners) {
      dbCarRefs.set(p.id, { userId: p.userId, carIds: p.cars.map((c) => c.id) });
    }
    const parentSeqById = new Map(
      partners
        .filter((p) => !p.parentPartnerId)
        .map((p) => [p.id, p.sequentialNumber] as const),
    );
    initialPartners = partners.map((p) => {
      const unreadReapply = (p as { unreadReapplyCount?: number }).unreadReapplyCount ?? 0;
      const unreadForAdmin = needsAdminAction(p.status)
        ? Math.max(1, unreadReapply)
        : unreadReapply;
      const settings = parseCompanySettings(p.companySettings);
      const phones = listedPartnerPhones({
        phone: p.phone,
        secondaryPhone: p.secondaryPhone,
        companySettings: p.companySettings,
      });
      const displaySeq = p.parentPartnerId
        ? (parentSeqById.get(p.parentPartnerId) ?? null)
        : p.sequentialNumber;
      const partnerCode = formatPartnerCode(displaySeq);
      const tourCode = formatTourCode(settings.tourSequentialNumber);
      const businessSectors = effectiveBusinessSectors(settings.businessSectors);
      return {
        id: p.id,
        searchText: partnerSearchText([
          p.companyName,
          p.contactName,
          p.user?.firstName,
          p.user?.lastName,
          settings.firstName,
          settings.lastName,
          settings.title,
          settings.legalName,
          p.email,
          settings.email,
          phones.phone,
          phones.secondaryPhone,
          p.personalId,
          partnerCode,
          tourCode,
          ...businessSectors,
        ]),
        displayName: partnerDisplayName(p),
        kind: p.kind as "COMPANY" | "PRIVATE",
        status: p.status,
        statusLabel: partnerStatusLabel(p.status),
        sequentialNumber: displaySeq,
        partnerCode,
        tourCode,
        businessSectors,
        personalId: p.personalId || "",
        fleetSize: p.fleetSize,
        carCount: p._count.cars,
        email: p.email,
        ...phones,
        country: countryNames(p.operatingCountryIso2s),
        countryIso2s: parseIso2List(p.operatingCountryIso2s),
        hasUser: Boolean(p.userId || p.parentPartnerId),
        unreadReapplyCount: unreadReapply,
        unreadForAdmin,
        updatedAt: p.updatedAt.toISOString(),
        source: "db" as const,
        telegramActive: Boolean(p.telegramChatId && p.telegramVerifiedAt),
        parentPartnerId: p.parentPartnerId || null,
        isCountryCabinet:
          Boolean(p.parentPartnerId) &&
          !(businessSectors.includes("tour") && !businessSectors.includes("fleet")),
      };
    });
  } catch (error) {
    console.error("[admin/partners]", error);
    dbOffline = isDbOfflineError(error);
    queryError = dbOffline ? dbOfflineMessage("Partner") : shortPrismaError(error);
  }

  try {
    const filePartners = await listFilePartnerApplications();
    const mapped: AdminPartnerRow[] = filePartners.map((p) => {
      const unreadReapply = p.unreadReapplyCount || 0;
      const unreadForAdmin = needsAdminAction(p.status)
        ? Math.max(1, p.unreadForAdmin || unreadReapply)
        : p.unreadForAdmin || unreadReapply;
      const settings = parseCompanySettings(
        (p as { companySettings?: unknown }).companySettings,
      );
      const partnerCode = p.sequentialNumber ? formatPartnerCode(p.sequentialNumber) : null;
      const tourCode = formatTourCode(settings.tourSequentialNumber);
      const businessSectors = effectiveBusinessSectors(settings.businessSectors);
      return {
        id: p.id,
        searchText: partnerSearchText([
          p.companyName,
          p.contactName,
          p.email,
          p.phone,
          p.secondaryPhone,
          p.personalId,
          partnerCode,
          tourCode,
          ...businessSectors,
        ]),
        displayName: p.companyName || p.contactName,
        kind: p.kind,
        status: p.status,
        statusLabel: partnerStatusLabel(p.status),
        sequentialNumber: p.sequentialNumber,
        partnerCode,
        tourCode,
        businessSectors,
        personalId: p.personalId || "",
        fleetSize: p.fleetSize,
        carCount: 0,
        email: p.email,
        ...listedPartnerPhones({
          phone: p.phone,
          secondaryPhone: p.secondaryPhone,
        }),
        country: countryNames(p.operatingCountryIso2s),
        countryIso2s: parseIso2List(p.operatingCountryIso2s),
        hasUser: false,
        unreadReapplyCount: unreadReapply,
        unreadForAdmin,
        updatedAt: p.updatedAt,
        source: "file" as const,
      };
    });
    if (dbOffline || initialPartners.length === 0) {
      initialPartners = mapped;
      if (mapped.length && dbOffline) {
        queryError =
          "Database offline — showing partner applications saved locally (.data/partner-applications.json).";
      }
    } else {
      const ids = new Set(initialPartners.map((p) => p.id));
      initialPartners = [...initialPartners, ...mapped.filter((p) => !ids.has(p.id))];
    }
  } catch (fileError) {
    console.warn("[admin/partners] file store", fileError);
  }

  try {
    const { listAllProfileModerationFiles } = await import(
      "@/lib/server/partner-profile-moderation-store"
    );
    const { readCompanySettingsFile } = await import("@/lib/server/partner-company-settings-store");
    const { loadLocalPartner } = await import("@/lib/auth/local-partner-store");
    const local = loadLocalPartner();
    const pendingProfiles = await listAllProfileModerationFiles();
    const ids = new Set(initialPartners.map((p) => p.id));
    for (const row of pendingProfiles) {
      if (!row.moderation.pendingChanges.length) continue;
      if (ids.has(row.partnerId)) {
        initialPartners = initialPartners.map((p) =>
          p.id === row.partnerId
            ? {
                ...p,
                status: p.status === "APPROVED" ? "PENDING_REMODERATION" : p.status,
                unreadReapplyCount: Math.max(p.unreadReapplyCount, row.moderation.unreadCount),
                unreadForAdmin: Math.max(p.unreadForAdmin, row.moderation.unreadCount || 1),
                updatedAt: row.moderation.pendingChanges[0]?.at || p.updatedAt,
              }
            : p,
        );
        continue;
      }
      const settings = await readCompanySettingsFile(row.partnerId);
      const email = settings?.email || local?.email || "";
      const { ensureFilePartnerSequentialNumber } = await import(
        "@/lib/server/ensure-file-partner-code"
      );
      const sequentialNumber = await ensureFilePartnerSequentialNumber({
        partnerId: row.partnerId,
        email,
      });
      const parsedSettings = parseCompanySettings(settings);
      const partnerCode = formatPartnerCode(sequentialNumber);
      const tourCode = formatTourCode(parsedSettings.tourSequentialNumber);
      const businessSectors = effectiveBusinessSectors(parsedSettings.businessSectors);
      initialPartners.push({
        id: row.partnerId,
        searchText: partnerSearchText([
          settings?.title,
          settings?.legalName,
          settings?.firstName,
          settings?.lastName,
          email,
          settings?.primaryPhone,
          settings?.secondaryPhone,
          partnerCode,
          tourCode,
          ...businessSectors,
        ]),
        displayName:
          settings?.title ||
          settings?.legalName ||
          (row.partnerId === local?.id ? local.companyName : row.partnerId),
        kind: "COMPANY",
        status: "PENDING_REMODERATION",
        statusLabel: partnerStatusLabel("PENDING_REMODERATION"),
        sequentialNumber,
        partnerCode,
        tourCode,
        businessSectors,
        personalId: "",
        fleetSize: 0,
        carCount: 0,
        email,
        ...listedPartnerPhones({
          phone: settings?.primaryPhone || "",
          secondaryPhone: settings?.secondaryPhone || "",
        }),
        country: countryNames(settings?.deliveryCountryIso2s),
        countryIso2s: parseIso2List(settings?.deliveryCountryIso2s),
        hasUser: false,
        unreadReapplyCount: row.moderation.unreadCount || 1,
        unreadForAdmin: Math.max(1, row.moderation.unreadCount || 1),
        updatedAt: row.moderation.pendingChanges[0]?.at || new Date().toISOString(),
        source: "file",
      });
      ids.add(row.partnerId);
    }
  } catch (profileError) {
    console.warn("[admin/partners] profile moderation files", profileError);
  }

  try {
    initialPartners = await Promise.all(
      initialPartners.map(async (p) => {
        const refs = dbCarRefs.get(p.id);
        const fileCars = await listFileCarsForPartner({
          partnerId: p.id,
          userId: refs?.userId || undefined,
          email: p.email,
        });
        const ids = new Set([...(refs?.carIds || []), ...fileCars.map((c) => c.id)]);
        return { ...p, carCount: Math.max(p.carCount, ids.size) };
      }),
    );
  } catch (carsError) {
    console.warn("[admin/partners] file cars", carsError);
  }

  const withoutSeed = initialPartners.filter((row) => !isSeedTestPartner(row));
  let partners = collapseCountryCabinetRows(withoutSeed);
  try {
    const { listCatalogTours } = await import("@/lib/server/tour-listings-store");
    const counts = new Map<string, number>();
    for (const tour of await listCatalogTours()) {
      const code = tour.partnerCode.trim();
      if (!code) continue;
      counts.set(code, (counts.get(code) || 0) + 1);
    }
    partners = partners.map((row) => {
      if (!row.businessSectors.includes("tour")) return row;
      return { ...row, tourCount: counts.get(row.tourCode || "") || 0 };
    });
  } catch (tourError) {
    console.warn("[admin/partners] tour counts", tourError);
  }
  return {
    partners,
    dbOffline,
    queryError,
  };
}

/**
 * One login / PRT = one admin row. Approved country-cabinet children fold into
 * the parent (countries + fleet). Suspended/removed cabinets stay out of the list.
 */
function collapseCountryCabinetRows(partners: AdminPartnerRow[]): AdminPartnerRow[] {
  const byId = new Map(partners.map((row) => [row.id, row]));
  const childrenByParent = new Map<string, AdminPartnerRow[]>();
  for (const row of partners) {
    const parentId = row.parentPartnerId?.trim();
    if (!parentId) continue;
    const list = childrenByParent.get(parentId) || [];
    list.push(row);
    childrenByParent.set(parentId, list);
  }

  const tourChild = (row: AdminPartnerRow) =>
    row.businessSectors.includes("tour") && !row.businessSectors.includes("fleet");

  const collapsed: AdminPartnerRow[] = [];
  for (const row of partners) {
    if (row.parentPartnerId && !tourChild(row)) continue;
    if (row.parentPartnerId && tourChild(row)) {
      if (
        (row.status === "APPROVED" || row.status === "PENDING_REMODERATION" || row.status === "REJECTED") &&
        byId.has(row.parentPartnerId)
      ) {
        collapsed.push({ ...row, isCountryCabinet: false });
      }
      continue;
    }
    const children = childrenByParent.get(row.id) || [];
    const activeChildren = children.filter(
      (child) => child.status === "APPROVED" && !tourChild(child),
    );
    if (!activeChildren.length) {
      collapsed.push(row);
      continue;
    }

    const isoSet = new Set(row.countryIso2s.map((iso) => iso.trim().toUpperCase()).filter(Boolean));
    let carCount = row.carCount;
    let fleetSize = row.fleetSize;
    let unreadReapplyCount = row.unreadReapplyCount;
    let unreadForAdmin = row.unreadForAdmin;
    let updatedAt = row.updatedAt;
    const searchParts = [row.searchText];

    for (const child of activeChildren) {
      for (const iso of child.countryIso2s) {
        const key = iso.trim().toUpperCase();
        if (key) isoSet.add(key);
      }
      carCount += child.carCount;
      fleetSize += child.fleetSize;
      unreadReapplyCount += child.unreadReapplyCount;
      unreadForAdmin += child.unreadForAdmin;
      if (child.updatedAt > updatedAt) updatedAt = child.updatedAt;
      searchParts.push(child.searchText);
    }

    const countryIso2s = [...isoSet];
    collapsed.push({
      ...row,
      countryIso2s,
      country: countryNames(countryIso2s),
      carCount,
      fleetSize,
      unreadReapplyCount,
      unreadForAdmin,
      updatedAt,
      searchText: partnerSearchText(searchParts),
      parentPartnerId: null,
      isCountryCabinet: false,
    });
  }

  // Orphan children (parent missing from this list) stay visible so admin can still act.
  for (const row of partners) {
    const parentId = row.parentPartnerId?.trim();
    if (!parentId) continue;
    if (byId.has(parentId)) continue;
    if (row.status !== "APPROVED") continue;
    collapsed.push({ ...row, parentPartnerId: null, isCountryCabinet: false });
  }

  return collapsed;
}

export function filterDirectoryPartners(partners: AdminPartnerRow[]) {
  return partners.filter(
    (p) =>
      ACTIVE_PARTNER_STATUSES.has(p.status) ||
      p.status === "REJECTED" ||
      PRIMARY_PARTNER_STATUSES.has(p.status) ||
      p.status === "PENDING_REMODERATION",
  );
}

export function filterQueuePartners(partners: AdminPartnerRow[]) {
  return partners.filter((p) => PENDING_PARTNER_STATUSES.has(p.status));
}
