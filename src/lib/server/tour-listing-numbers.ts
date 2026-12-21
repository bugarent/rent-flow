import "server-only";

import { join } from "node:path";
import { dataRoot } from "@/lib/persistent-paths";
import { mkdir, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";

/** First tour listing number. Each new tour registration takes the next integer. */
export const TOUR_LISTING_NUMBER_START = 1000;

const STORE = join(dataRoot(), "tour-listing-numbers.json");

type NumberStore = {
  next: number;
  byKey: Record<string, number>;
};

function parseStore(raw: string | null): NumberStore {
  if (!raw) return { next: TOUR_LISTING_NUMBER_START, byKey: {} };
  try {
    const parsed = JSON.parse(raw) as { next?: unknown; byKey?: unknown };
    const byKey: Record<string, number> = {};
    if (parsed?.byKey && typeof parsed.byKey === "object" && !Array.isArray(parsed.byKey)) {
      for (const [key, value] of Object.entries(parsed.byKey as Record<string, unknown>)) {
        const id = key.trim();
        const n = Math.trunc(Number(value));
        if (id && Number.isInteger(n) && n >= TOUR_LISTING_NUMBER_START) byKey[id] = n;
      }
    }
    let next = Math.trunc(Number(parsed?.next));
    if (!Number.isInteger(next) || next < TOUR_LISTING_NUMBER_START) next = TOUR_LISTING_NUMBER_START;
    for (const n of Object.values(byKey)) next = Math.max(next, n + 1);
    return { next, byKey };
  } catch {
    return { next: TOUR_LISTING_NUMBER_START, byKey: {} };
  }
}

/**
 * Give each tour one stable number. `groups` are oldest first; every key in a
 * group (listing id and slug) shares that tour's number. Existing numbers stay.
 */
export async function ensureTourListingNumbers(groups: string[][]): Promise<Record<string, number>> {
  return withStoreLock(STORE, async () => {
    const store = parseStore(await readFileForUpdate(STORE));
    let changed = false;
    for (const group of groups) {
      const keys = [...new Set(group.map((key) => key.trim()).filter(Boolean))];
      if (!keys.length) continue;
      const existing = keys
        .map((key) => store.byKey[key])
        .find((n) => Number.isInteger(n) && n >= TOUR_LISTING_NUMBER_START);
      const number = existing ?? store.next;
      if (existing == null) {
        store.next = number + 1;
        changed = true;
      }
      for (const key of keys) {
        if (store.byKey[key] !== number) {
          store.byKey[key] = number;
          changed = true;
        }
      }
    }
    if (changed) {
      await mkdir(dataRoot(), { recursive: true });
      await writeFile(STORE, JSON.stringify(store, null, 2), "utf8");
    }
    return store.byKey;
  });
}

/** Assign the next number when a tour is first registered. Safe to call again. */
export async function assignTourListingNumber(keys: string[]): Promise<number> {
  const map = await ensureTourListingNumbers([keys]);
  const hit = keys.map((key) => map[key.trim()]).find((n) => Number.isInteger(n));
  if (!hit) throw new Error("Could not assign a tour number");
  return hit;
}
