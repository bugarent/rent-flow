import "server-only";

import { ListingStatus, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isListingInModeration } from "@/lib/cars/listing-visibility";
import { listFileCars } from "@/lib/server/partner-cars-store";

async function queueInputs() {
  const fileCars = await listFileCars();
  const filePendingIds = fileCars.filter((car) => isListingInModeration(car.status)).map((car) => car.id);
  const where: Prisma.CarWhereInput = {
    OR: [
      { status: { in: [ListingStatus.PENDING, ListingStatus.PENDING_REMODERATION] } },
      ...(filePendingIds.length ? [{ id: { in: filePendingIds } }] : []),
    ],
  };
  return { fileCars, where };
}

/** When a car exists in both stores, the newer copy decides, as on the admin cars list. */
function resolveQueue<T extends { id: string; status: string; updatedAt: Date }>(
  rows: T[],
  fileCars: Awaited<ReturnType<typeof listFileCars>>,
) {
  const fileById = new Map(fileCars.map((car) => [car.id, car]));
  const dbById = new Map(rows.map((row) => [row.id, row]));
  const fileWins = (id: string) => {
    const file = fileById.get(id);
    const row = dbById.get(id);
    if (!file) return false;
    if (!row) return true;
    return Date.parse(file.updatedAt) >= row.updatedAt.getTime();
  };
  return {
    dbCars: rows.filter((row) => isListingInModeration(row.status) && !fileWins(row.id)),
    fileCars: fileCars.filter((car) => isListingInModeration(car.status) && fileWins(car.id)),
  };
}

export async function loadModerationCarQueue() {
  const { fileCars, where } = await queueInputs();
  const rows = await prisma.car.findMany({ where, orderBy: { updatedAt: "desc" } });
  return resolveQueue(rows, fileCars);
}

export async function listModerationCarIds() {
  const { fileCars, where } = await queueInputs();
  const rows = await prisma.car.findMany({
    where,
    select: { id: true, status: true, updatedAt: true },
  });
  const queue = resolveQueue(rows, fileCars);
  return [...queue.dbCars, ...queue.fileCars].map((car) => car.id);
}
