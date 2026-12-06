import "server-only";

import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { dataRoot } from "@/lib/persistent-paths";
import { mkdir, readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import {
  normalizeCabinetIso2,
  type CountryCabinetApplication,
  type CountryCabinetSnapshot,
  type CountryCabinetStatus,
} from "@/lib/partners/country-cabinet";

const STORE = join(dataRoot(), "partner-country-cabinets.json");

type StoreFile = {
  applications: CountryCabinetApplication[];
};

function emptyStore(): StoreFile {
  return { applications: [] };
}

function parseStore(raw: string | null): StoreFile {
  if (!raw) return emptyStore();
  try {
    const parsed = JSON.parse(raw) as Partial<StoreFile>;
    const applications = Array.isArray(parsed.applications)
      ? (parsed.applications as CountryCabinetApplication[])
      : [];
    return { applications };
  } catch {
    return emptyStore();
  }
}

async function readStore(): Promise<StoreFile> {
  try {
    return parseStore(await readFile(STORE, "utf8"));
  } catch {
    return emptyStore();
  }
}

async function writeStore(store: StoreFile) {
  await mkdir(dataRoot(), { recursive: true });
  await writeFile(STORE, JSON.stringify(store, null, 2), "utf8");
}

function sortNewest(a: CountryCabinetApplication, b: CountryCabinetApplication) {
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

export async function listCountryCabinetApplications(): Promise<CountryCabinetApplication[]> {
  const store = await readStore();
  return [...store.applications].sort(sortNewest);
}

export async function listCountryCabinetsForParent(
  parentPartnerId: string,
): Promise<CountryCabinetApplication[]> {
  const id = parentPartnerId.trim();
  if (!id) return [];
  const store = await readStore();
  return store.applications.filter((row) => row.parentPartnerId === id).sort(sortNewest);
}

export async function getCountryCabinetUnreadTotal(): Promise<number> {
  const rows = await listCountryCabinetApplications();
  return rows.reduce((sum, row) => sum + (Number(row.unreadForAdmin) || 0), 0);
}

export async function getCountryCabinetById(id: string): Promise<CountryCabinetApplication | null> {
  const store = await readStore();
  return store.applications.find((row) => row.id === id) ?? null;
}

export async function createCountryCabinetApplication(input: {
  parentPartnerId: string;
  parentEmail: string;
  parentCompanyName: string;
  snapshot: CountryCabinetSnapshot;
}): Promise<CountryCabinetApplication> {
  const countryIso2 = normalizeCabinetIso2(input.snapshot.countryIso2);
  if (!countryIso2) throw new Error("country required");

  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const parentId = input.parentPartnerId.trim();
    const duplicate = store.applications.find(
      (row) =>
        row.parentPartnerId === parentId &&
        row.countryIso2 === countryIso2 &&
        (row.status === "PENDING" || row.status === "APPROVED"),
    );
    if (duplicate) {
      throw new Error(
        duplicate.status === "APPROVED" ? "country_cabinet_exists" : "country_cabinet_pending",
      );
    }

    const now = new Date().toISOString();
    const row: CountryCabinetApplication = {
      id: `ccab_${randomUUID()}`,
      parentPartnerId: parentId,
      parentEmail: input.parentEmail.trim().toLowerCase(),
      parentCompanyName: input.parentCompanyName.trim() || input.parentEmail,
      status: "PENDING",
      countryIso2,
      snapshot: { ...input.snapshot, countryIso2 },
      childPartnerId: null,
      rejectionNote: null,
      unreadForAdmin: 1,
      createdAt: now,
      updatedAt: now,
    };
    store.applications = [row, ...store.applications];
    await writeStore(store);
    return row;
  });
}

export async function updateCountryCabinetApplication(
  id: string,
  patch: Partial<
    Pick<CountryCabinetApplication, "status" | "childPartnerId" | "rejectionNote" | "unreadForAdmin">
  >,
): Promise<CountryCabinetApplication | null> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const index = store.applications.findIndex((row) => row.id === id);
    if (index < 0) return null;
    const existing = store.applications[index];
    const next: CountryCabinetApplication = {
      ...existing,
      ...patch,
      status: (patch.status as CountryCabinetStatus | undefined) ?? existing.status,
      updatedAt: new Date().toISOString(),
    };
    store.applications[index] = next;
    await writeStore(store);
    return next;
  });
}

export async function markCountryCabinetRead(id: string): Promise<void> {
  await updateCountryCabinetApplication(id, { unreadForAdmin: 0 });
}

/** Partner-initiated removal of a clone cabinet (not the main/root cabinet). */
export async function removeCountryCabinetApplication(
  id: string,
  parentPartnerId: string,
): Promise<CountryCabinetApplication | null> {
  const parentId = parentPartnerId.trim();
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const index = store.applications.findIndex((row) => row.id === id);
    if (index < 0) return null;
    const existing = store.applications[index];
    if (existing.parentPartnerId !== parentId) return null;
    if (existing.status !== "APPROVED" && existing.status !== "PENDING") return null;
    const next: CountryCabinetApplication = {
      ...existing,
      status: "REJECTED",
      rejectionNote: existing.rejectionNote || "removed_by_partner",
      unreadForAdmin: 0,
      updatedAt: new Date().toISOString(),
    };
    store.applications[index] = next;
    await writeStore(store);
    return next;
  });
}
