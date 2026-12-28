import { dataRoot } from "@/lib/persistent-paths";
import "server-only";

import { mkdir, readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import { join } from "node:path";

const DATA_DIR = dataRoot();
const DATA_FILE = join(DATA_DIR, "partner-booking-responses.json");

type StoreFile = { confirmedIds: string[] };

function parseStore(raw: string | null): StoreFile {
  if (!raw) return { confirmedIds: [] };
  const parsed = JSON.parse(raw) as Partial<StoreFile>;
  const ids = Array.isArray(parsed.confirmedIds)
    ? parsed.confirmedIds.map(String).filter(Boolean)
    : [];
  return { confirmedIds: [...new Set(ids)] };
}

async function readStore(): Promise<StoreFile> {
  try {
    return parseStore(await readFile(DATA_FILE, "utf8"));
  } catch {
    return { confirmedIds: [] };
  }
}

/** Car partner reviewed this booking and is handling it. */
export async function markPartnerBookingConfirmed(bookingId: string) {
  const id = String(bookingId || "").trim();
  if (!id) return;
  await withStoreLock(DATA_FILE, async () => {
    const store = parseStore(await readFileForUpdate(DATA_FILE));
    if (store.confirmedIds.includes(id)) return;
    store.confirmedIds.unshift(id);
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
  });
}

export async function listPartnerConfirmedBookingIds(): Promise<Set<string>> {
  return new Set((await readStore()).confirmedIds);
}

/** Acknowledged ids limited to the bookings a page is showing. */
export async function acknowledgedBookingIdsFor(rows: Array<{ id: string }>): Promise<string[]> {
  const confirmed = await listPartnerConfirmedBookingIds();
  return rows.filter((row) => confirmed.has(row.id)).map((row) => row.id);
}
