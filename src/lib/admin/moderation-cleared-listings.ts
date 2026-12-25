/** Client helpers so approved/rejected listings leave the moderation queue without a hard refresh. */

export const MODERATION_CLEARED_LISTINGS_KEY = "rac-moderation-cleared-listings";

export type ClearedListingMark = {
  id: string;
  clearedAt: number;
  updatedAt: string;
};

function cleanId(value: unknown): string {
  return String(value || "").trim();
}

function parseMark(value: unknown): ClearedListingMark | null {
  if (typeof value === "string") {
    const id = cleanId(value);
    // Legacy ids had no timestamp, so a later resubmission stayed hidden for the whole tab session.
    return id ? { id, clearedAt: 0, updatedAt: "" } : null;
  }
  if (!value || typeof value !== "object") return null;
  const row = value as { id?: unknown; clearedAt?: unknown; updatedAt?: unknown };
  const id = cleanId(row.id);
  if (!id) return null;
  const clearedAt = Number(row.clearedAt);
  return {
    id,
    clearedAt: Number.isFinite(clearedAt) ? clearedAt : 0,
    updatedAt: String(row.updatedAt || "").trim(),
  };
}

export function rememberClearedListing(carId: string, updatedAt?: string) {
  if (typeof window === "undefined") return;
  const id = cleanId(carId);
  if (!id) return;
  try {
    const next = readClearedListings().filter((mark) => mark.id !== id);
    next.push({
      id,
      clearedAt: Date.now(),
      updatedAt: String(updatedAt || "").trim(),
    });
    sessionStorage.setItem(MODERATION_CLEARED_LISTINGS_KEY, JSON.stringify(next.slice(-80)));
  } catch {
    /* ignore quota / private mode */
  }
}

export function readClearedListings(): ClearedListingMark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(MODERATION_CLEARED_LISTINGS_KEY);
    const prev = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(prev)) return [];
    const marks: ClearedListingMark[] = [];
    const seen = new Set<string>();
    for (const value of prev) {
      const mark = parseMark(value);
      if (!mark || seen.has(mark.id)) continue;
      seen.add(mark.id);
      marks.push(mark);
    }
    return marks;
  } catch {
    return [];
  }
}

/** Hide only the submission that was decided. A newer pending update must show again. */
export function listingStillCleared(
  carId: string,
  listingUpdatedAt: string | null | undefined,
  marks: ClearedListingMark[],
): boolean {
  const id = cleanId(carId);
  const mark = marks.find((row) => row.id === id);
  if (!mark) return false;
  if (!mark.clearedAt && !mark.updatedAt) return false;
  const listingMs = Date.parse(String(listingUpdatedAt || ""));
  const markedMs = Date.parse(mark.updatedAt);
  if (Number.isFinite(listingMs) && Number.isFinite(markedMs) && listingMs > markedMs) return false;
  if (Number.isFinite(listingMs) && mark.clearedAt > 0 && listingMs > mark.clearedAt) return false;
  return true;
}

/** Build moderation listings URL with `done=<carId>` so the hub can hide it immediately. */
export function moderationListingsHrefAfterDecision(backHref: string, carId: string): string {
  const id = String(carId || "").trim();
  const base = String(backHref || "").trim() || "/admin505/moderation?tab=listings";
  const url = new URL(base, "http://local.invalid");
  if (!url.searchParams.get("tab")) url.searchParams.set("tab", "listings");
  if (id) url.searchParams.set("done", id);
  return `${url.pathname}${url.search}`;
}
