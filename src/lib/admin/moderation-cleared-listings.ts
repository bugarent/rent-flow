/** Client helpers so approved/rejected listings leave the moderation queue without a hard refresh. */

export const MODERATION_CLEARED_LISTINGS_KEY = "rac-moderation-cleared-listings";

export function rememberClearedListing(carId: string) {
  if (typeof window === "undefined") return;
  const id = String(carId || "").trim();
  if (!id) return;
  try {
    const raw = sessionStorage.getItem(MODERATION_CLEARED_LISTINGS_KEY);
    const prev = raw ? (JSON.parse(raw) as unknown) : [];
    const list = Array.isArray(prev)
      ? prev.filter((value): value is string => typeof value === "string" && value.trim().length > 0)
      : [];
    if (!list.includes(id)) list.push(id);
    sessionStorage.setItem(MODERATION_CLEARED_LISTINGS_KEY, JSON.stringify(list.slice(-80)));
  } catch {
    /* ignore quota / private mode */
  }
}

export function readClearedListings(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(MODERATION_CLEARED_LISTINGS_KEY);
    const prev = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(prev)) return [];
    return prev.filter((value): value is string => typeof value === "string" && value.trim().length > 0);
  } catch {
    return [];
  }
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
