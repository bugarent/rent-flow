import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AdminTourCard, FleetTourCabinetView, TourFleetCabinetView } from "@/lib/admin/admin-tour-card";
import { formatTourCode } from "@/lib/ids";
import { buildTourPartnerLinks, type TourLinkPartnerInput } from "@/lib/admin/tour-partner-links";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { bodyTypeFromCarDescription, countriesFromCarDescription } from "@/lib/cars/listing-meta";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { loadFleetTourCabinetView, toAdminTourCard } from "@/lib/server/fleet-tour-cabinet-view";
import { listFilePartnerApplications } from "@/lib/server/partner-applications-store";
import { mergeFileCarsIntoPartnerRows } from "@/lib/server/partner-cars-store";
import { readCompanySettingsFile, resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { getTourCabinetByChildId, getTourCabinetForParent } from "@/lib/server/partner-tour-cabinets-store";
import { listPartnerCabinetTours } from "@/lib/server/tour-listings-store";

const SELECT = {
  id: true,
  companyName: true,
  sequentialNumber: true,
  parentPartnerId: true,
  status: true,
  companySettings: true,
  email: true,
  phone: true,
  userId: true,
} satisfies Prisma.PartnerSelect;

type Row = TourLinkPartnerInput & { email?: string | null; userId?: string | null; file?: boolean };

async function dbRows(where: Prisma.PartnerWhereInput): Promise<Row[]> {
  try {
    const rows = await prisma.partner.findMany({ where, select: SELECT });
    return await Promise.all(
      rows.map(async (row) => ({ ...row, companySettings: await resolveCompanySettings(row) })),
    );
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
    return [];
  }
}

async function fileRows(): Promise<Row[]> {
  const files = await listFilePartnerApplications().catch(() => []);
  return files.map((file) => ({ ...file, file: true }));
}

function groupOf(row: Row) {
  return parseCompanySettings(row.companySettings).multiSectorGroupId || "";
}

/** The partner plus every row that may be its other cabinet. */
async function relatedRows(start: Row, files: Row[]): Promise<Row[]> {
  const byId = new Map<string, Row>([[start.id, start]]);
  const add = (rows: Row[]) => {
    for (const row of rows) if (!byId.has(row.id)) byId.set(row.id, row);
  };

  const [asChild, asParent] = await Promise.all([
    getTourCabinetByChildId(start.id),
    getTourCabinetForParent(start.id),
  ]);
  const rootId = start.parentPartnerId || asChild?.parentPartnerId || start.id;
  const linkedIds = [rootId, asParent?.childPartnerId || ""].filter(Boolean);
  add(await dbRows({ OR: [{ id: { in: linkedIds } }, { parentPartnerId: rootId }] }));

  const root = byId.get(rootId);
  const groupId = groupOf(start) || (root ? groupOf(root) : "");
  if (groupId) {
    add(await dbRows({ companySettings: { path: ["multiSectorGroupId"], equals: groupId } }));
    add(files.filter((file) => groupOf(file) === groupId));
  }
  return [...byId.values()];
}

async function fleetCars(fleet: Row) {
  const cars = fleet.file
    ? []
    : await prisma.car.findMany({
        where: { partnerId: fleet.id },
        include: { photos: { take: 1 } },
      });
  return mergeFileCarsIntoPartnerRows(
    cars.map((car) => ({
      id: car.id,
      title: car.title,
      make: car.make,
      model: car.model,
      year: car.year,
      status: car.status,
      photoUrl: car.photos?.[0]?.url ?? null,
      country: countriesFromCarDescription(car.description),
      bodyType: bodyTypeFromCarDescription(car.description),
    })),
    fleet.file
      ? { partnerId: fleet.id, email: fleet.email }
      : { partnerId: fleet.id, userId: fleet.userId || undefined, email: fleet.email },
  );
}

/** Same tour set the tour partner's own details page lists. */
async function tourCards(partnerId: string, partnerCode: string): Promise<AdminTourCard[]> {
  const listing = await prisma.tourListing
    .findFirst({ where: { partnerCode }, select: { partnerId: true } })
    .catch(() => null);
  const tours = await listPartnerCabinetTours(listing?.partnerId || partnerId, partnerCode);
  return tours.map(toAdminTourCard);
}

/** The other cabinet of an account that has both a car cabinet and a tour cabinet active. */
export async function loadPairedCabinetView(partnerId: string): Promise<{
  cabinet: FleetTourCabinetView | null;
  fleet: TourFleetCabinetView | null;
  ownTours?: AdminTourCard[];
}> {
  const none = { cabinet: null, fleet: null };
  const files = await fileRows();
  let start: Row | undefined = (await dbRows({ id: partnerId }))[0];
  if (!start) {
    const file = files.find((row) => row.id === partnerId);
    if (!file) return none;
    start = { ...file, companySettings: (await readCompanySettingsFile(file.id)) || file.companySettings };
  }
  const startSettings = parseCompanySettings(start.companySettings);
  const sector = primaryBusinessSector(startSettings.businessSectors);
  const ownCode = sector === "tour" ? formatTourCode(startSettings.tourSequentialNumber) || "" : "";
  if (!ownCode) return loadPair(partnerId, start, files, sector);
  const [pair, own] = await Promise.all([
    loadPair(partnerId, start, files, sector),
    tourCards(partnerId, ownCode).catch(() => null),
  ]);
  return own ? { ...pair, ownTours: own } : pair;
}

async function loadPair(
  partnerId: string,
  start: Row,
  files: Row[],
  sector: string,
): Promise<{ cabinet: FleetTourCabinetView | null; fleet: TourFleetCabinetView | null }> {
  const none = { cabinet: null, fleet: null };
  if (!partnerCanAccessPortal(start.status)) return none;
  if (sector !== "tour") {
    const live = await loadFleetTourCabinetView(partnerId);
    if (live) {
      const listing = await prisma.tourListing
        .findFirst({ where: { partnerCode: live.partnerCode }, select: { partnerId: true } })
        .catch(() => null);
      if (listing?.partnerId && listing.partnerId !== live.partnerId) {
        const tours = await listPartnerCabinetTours(listing.partnerId, live.partnerCode);
        return { cabinet: { ...live, tours: tours.map(toAdminTourCard) }, fleet: null };
      }
      return { cabinet: live, fleet: null };
    }
  }

  const rows = await relatedRows(start, files);
  const link = buildTourPartnerLinks(rows).resolve(partnerId);
  if (!link?.fleetDetailId || !link.tourDetailId || link.fleetDetailId === link.tourDetailId) return none;

  const fleet = rows.find((row) => row.id === link.fleetDetailId);
  const tour = rows.find((row) => row.id === link.tourDetailId);
  if (!fleet || !tour || !partnerCanAccessPortal(fleet.status) || !partnerCanAccessPortal(tour.status)) {
    return none;
  }
  const app = await getTourCabinetByChildId(tour.id);
  if (app && !tourCabinetIsLive(app)) return none;

  if (sector === "tour") {
    if (tour.id !== partnerId) return none;
    return {
      cabinet: null,
      fleet: { partnerId: fleet.id, partnerCode: link.fleetCode, cars: await fleetCars(fleet) },
    };
  }
  if (fleet.id !== partnerId) return none;
  return {
    cabinet: { partnerId: tour.id, partnerCode: link.tourCode, tours: await tourCards(tour.id, link.tourCode) },
    fleet: null,
  };
}
