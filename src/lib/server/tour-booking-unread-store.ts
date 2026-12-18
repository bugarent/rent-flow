import "server-only";

import { readFile, writeFile } from "@/lib/server/durable-fs";
import { ensureDataDir, resolveDataFile } from "@/lib/server/data-paths";

type Audience = "admin" | "partner";

type StoreFile = {
  adminIds: string[];
  partnerIds: string[];
  /** Admin already opened these from the booking details. */
  adminOpenedIds: string[];
  /** Partner opened, confirmed, or rejected these. */
  partnerHandledIds: string[];
};

async function unreadPath() {
  return resolveDataFile("bookings", "tour-booking-unread.json");
}

async function readStore(): Promise<StoreFile> {
  try {
    const raw = await readFile(await unreadPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreFile>;
    const list = (value: unknown) =>
      Array.isArray(value) ? [...new Set(value.map(String).filter(Boolean))] : [];
    return {
      adminIds: list(parsed.adminIds),
      partnerIds: list(parsed.partnerIds),
      adminOpenedIds: list(parsed.adminOpenedIds),
      partnerHandledIds: list(parsed.partnerHandledIds),
    };
  } catch {
    return { adminIds: [], partnerIds: [], adminOpenedIds: [], partnerHandledIds: [] };
  }
}

async function writeStore(store: StoreFile) {
  await ensureDataDir("bookings");
  await writeFile(await unreadPath(), JSON.stringify(store, null, 2), "utf8");
}

function idsOf(store: StoreFile, audience: Audience) {
  return audience === "admin" ? store.adminIds : store.partnerIds;
}

export async function markTourBookingUnread(bookingId: string) {
  const id = String(bookingId || "").trim();
  if (!id) return;
  const store = await readStore();
  if (!store.adminIds.includes(id)) store.adminIds.unshift(id);
  if (!store.partnerIds.includes(id)) store.partnerIds.unshift(id);
  await writeStore(store);
}

export async function markTourBookingRead(bookingId: string, audience: Audience) {
  const id = String(bookingId || "").trim();
  if (!id) return;
  const store = await readStore();
  if (audience === "admin") {
    store.adminIds = store.adminIds.filter((item) => item !== id);
    if (!store.adminOpenedIds.includes(id)) store.adminOpenedIds.unshift(id);
  } else {
    store.partnerIds = store.partnerIds.filter((item) => item !== id);
    if (!store.partnerHandledIds.includes(id)) store.partnerHandledIds.unshift(id);
  }
  await writeStore(store);
}

/** Bookings the admin has not opened from details. */
export async function unseenAdminTourBookingIds(allIds: string[]): Promise<string[]> {
  const opened = new Set((await readStore()).adminOpenedIds);
  return allIds.filter((id) => !opened.has(id));
}

/** Pending bookings the partner has not opened, confirmed, or rejected. */
export async function unseenPartnerTourBookingIds(rows: { id: string; status: string }[]): Promise<string[]> {
  const handled = new Set((await readStore()).partnerHandledIds);
  return rows.filter((row) => row.status === "PENDING" && !handled.has(row.id)).map((row) => row.id);
}

export async function listTourBookingUnread(audience: Audience): Promise<string[]> {
  const store = await readStore();
  return [...idsOf(store, audience)];
}

/** Drop ids that no longer exist. Uses the full booking set so one partner cannot clear another's notices. */
export async function pruneTourBookingUnread(existingIds: Iterable<string>) {
  const keep = new Set([...existingIds].map(String));
  const store = await readStore();
  const adminIds = store.adminIds.filter((id) => keep.has(id));
  const partnerIds = store.partnerIds.filter((id) => keep.has(id));
  const adminOpenedIds = store.adminOpenedIds.filter((id) => keep.has(id));
  const partnerHandledIds = store.partnerHandledIds.filter((id) => keep.has(id));
  if (
    adminIds.length === store.adminIds.length &&
    partnerIds.length === store.partnerIds.length &&
    adminOpenedIds.length === store.adminOpenedIds.length &&
    partnerHandledIds.length === store.partnerHandledIds.length
  ) {
    return adminIds.length;
  }
  await writeStore({ adminIds, partnerIds, adminOpenedIds, partnerHandledIds });
  return adminIds.length;
}
