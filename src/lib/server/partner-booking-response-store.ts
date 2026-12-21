import { dataRoot } from "@/lib/persistent-paths";
import "server-only";

import { mkdir, readFile, writeFile } from "@/lib/server/durable-fs";
import { join } from "node:path";

const DATA_DIR = dataRoot();
const DATA_FILE = join(DATA_DIR, "partner-booking-responses.json");

type StoreFile = { confirmedIds: string[] };

async function readStore(): Promise<StoreFile> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoreFile>;
    const ids = Array.isArray(parsed.confirmedIds)
      ? parsed.confirmedIds.map(String).filter(Boolean)
      : [];
    return { confirmedIds: [...new Set(ids)] };
  } catch {
    return { confirmedIds: [] };
  }
}

/** Car partner marked this booking as confirmed. (Rejecting uses the existing UNFULFILLED status.) */
export async function markPartnerBookingConfirmed(bookingId: string) {
  const id = String(bookingId || "").trim();
  if (!id) return;
  const store = await readStore();
  if (store.confirmedIds.includes(id)) return;
  store.confirmedIds.unshift(id);
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(store, null, 2), "utf8");
}

export async function listPartnerConfirmedBookingIds(): Promise<Set<string>> {
  return new Set((await readStore()).confirmedIds);
}
