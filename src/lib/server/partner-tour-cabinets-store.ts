import "server-only";

import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { dataRoot } from "@/lib/persistent-paths";
import { mkdir, readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import type { TourCabinetApplication, TourCabinetStatus } from "@/lib/partners/tour-cabinet";

const STORE = join(dataRoot(), "partner-tour-cabinets.json");

type StoreFile = {
  applications: TourCabinetApplication[];
};

function emptyStore(): StoreFile {
  return { applications: [] };
}

function parseStore(raw: string | null): StoreFile {
  if (!raw) return emptyStore();
  const parsed = JSON.parse(raw) as Partial<StoreFile>;
  const applications = Array.isArray(parsed.applications)
    ? (parsed.applications as TourCabinetApplication[])
    : [];
  return { applications };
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

function sortNewest(a: TourCabinetApplication, b: TourCabinetApplication) {
  return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
}

function normalizeRow(row: TourCabinetApplication): TourCabinetApplication {
  return {
    ...row,
    enabled: row.status === "APPROVED" ? row.enabled !== false : false,
    childPartnerId: row.childPartnerId || null,
    rejectionNote: row.rejectionNote || null,
    unreadForAdmin: Number(row.unreadForAdmin) || 0,
  };
}

export async function listTourCabinetApplications(): Promise<TourCabinetApplication[]> {
  const store = await readStore();
  return store.applications.map(normalizeRow).sort(sortNewest);
}

export async function getTourCabinetForParent(
  parentPartnerId: string,
): Promise<TourCabinetApplication | null> {
  const id = parentPartnerId.trim();
  if (!id) return null;
  const store = await readStore();
  const rows = store.applications.map(normalizeRow).filter((row) => row.parentPartnerId === id);
  return rows.sort(sortNewest)[0] ?? null;
}

export async function getTourCabinetById(id: string): Promise<TourCabinetApplication | null> {
  const store = await readStore();
  const row = store.applications.find((item) => item.id === id);
  return row ? normalizeRow(row) : null;
}

export async function getTourCabinetByChildId(
  childPartnerId: string,
): Promise<TourCabinetApplication | null> {
  const id = childPartnerId.trim();
  if (!id) return null;
  const store = await readStore();
  const row = store.applications.map(normalizeRow).find((item) => item.childPartnerId === id);
  return row ?? null;
}

export async function getTourCabinetUnreadTotal(): Promise<number> {
  const rows = await listTourCabinetApplications();
  return rows.reduce((sum, row) => sum + (row.status === "PENDING" ? row.unreadForAdmin : 0), 0);
}

export async function requestTourCabinet(input: {
  parentPartnerId: string;
  parentEmail: string;
  parentCompanyName: string;
}): Promise<TourCabinetApplication> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const parentId = input.parentPartnerId.trim();
    const existing = store.applications
      .map(normalizeRow)
      .filter((row) => row.parentPartnerId === parentId)
      .sort(sortNewest)[0];

    if (existing?.status === "PENDING") return existing;
    if (existing?.status === "APPROVED" && existing.childPartnerId) {
      if (existing.enabled) return existing;
      const now = new Date().toISOString();
      const next: TourCabinetApplication = {
        ...existing,
        enabled: true,
        rejectionNote: null,
        unreadForAdmin: 0,
        updatedAt: now,
      };
      const index = store.applications.findIndex((row) => row.id === existing.id);
      store.applications[index] = next;
      await writeStore(store);
      return next;
    }

    const now = new Date().toISOString();
    const row: TourCabinetApplication = {
      id: `tcab_${randomUUID()}`,
      parentPartnerId: parentId,
      parentEmail: input.parentEmail.trim().toLowerCase(),
      parentCompanyName: input.parentCompanyName.trim() || input.parentEmail,
      status: "PENDING",
      enabled: false,
      childPartnerId: existing?.childPartnerId ?? null,
      rejectionNote: null,
      unreadForAdmin: 1,
      createdAt: now,
      updatedAt: now,
    };
    store.applications = [row, ...store.applications.filter((item) => item.parentPartnerId !== parentId)];
    await writeStore(store);
    return row;
  });
}

/**
 * Open the tours cabinet for a partner who registered for both sectors at once.
 * An existing link to the same child keeps the partner's own on/off choice.
 */
export async function linkApprovedTourCabinet(input: {
  parentPartnerId: string;
  parentEmail: string;
  parentCompanyName: string;
  childPartnerId: string;
}): Promise<TourCabinetApplication> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const parentId = input.parentPartnerId.trim();
    const existing = store.applications
      .map(normalizeRow)
      .filter((row) => row.parentPartnerId === parentId)
      .sort(sortNewest)[0];
    if (existing?.status === "APPROVED" && existing.childPartnerId) return existing;

    const now = new Date().toISOString();
    const row: TourCabinetApplication = {
      id: existing?.id || `tcab_${randomUUID()}`,
      parentPartnerId: parentId,
      parentEmail: input.parentEmail.trim().toLowerCase(),
      parentCompanyName: input.parentCompanyName.trim() || input.parentEmail,
      status: "APPROVED",
      enabled: true,
      childPartnerId: input.childPartnerId,
      rejectionNote: null,
      unreadForAdmin: 0,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    store.applications = [row, ...store.applications.filter((item) => item.parentPartnerId !== parentId)];
    await writeStore(store);
    return row;
  });
}

export async function setTourCabinetEnabled(
  parentPartnerId: string,
  enabled: boolean,
): Promise<TourCabinetApplication | null> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const parentId = parentPartnerId.trim();
    const index = store.applications.findIndex(
      (row) => row.parentPartnerId === parentId && row.status === "APPROVED" && row.childPartnerId,
    );
    if (index < 0) return null;
    const existing = normalizeRow(store.applications[index]);
    const next: TourCabinetApplication = {
      ...existing,
      enabled,
      updatedAt: new Date().toISOString(),
    };
    store.applications[index] = next;
    await writeStore(store);
    return next;
  });
}

export async function cancelPendingTourCabinet(
  parentPartnerId: string,
): Promise<TourCabinetApplication | null> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const parentId = parentPartnerId.trim();
    const index = store.applications.findIndex(
      (row) => row.parentPartnerId === parentId && row.status === "PENDING",
    );
    if (index < 0) return null;
    const existing = normalizeRow(store.applications[index]);
    const next: TourCabinetApplication = {
      ...existing,
      status: "CANCELLED",
      enabled: false,
      unreadForAdmin: 0,
      updatedAt: new Date().toISOString(),
    };
    store.applications[index] = next;
    await writeStore(store);
    return next;
  });
}

export async function updateTourCabinetApplication(
  id: string,
  patch: Partial<
    Pick<
      TourCabinetApplication,
      "status" | "enabled" | "childPartnerId" | "rejectionNote" | "unreadForAdmin"
    >
  >,
): Promise<TourCabinetApplication | null> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    const index = store.applications.findIndex((row) => row.id === id);
    if (index < 0) return null;
    const existing = normalizeRow(store.applications[index]);
    const status = (patch.status as TourCabinetStatus | undefined) ?? existing.status;
    const next: TourCabinetApplication = {
      ...existing,
      ...patch,
      status,
      enabled: patch.enabled ?? (status === "APPROVED" ? existing.enabled || true : false),
      updatedAt: new Date().toISOString(),
    };
    store.applications[index] = next;
    await writeStore(store);
    return next;
  });
}

export async function markTourCabinetRead(id: string): Promise<void> {
  await updateTourCabinetApplication(id, { unreadForAdmin: 0 });
}
