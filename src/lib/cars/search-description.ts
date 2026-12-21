import { parseCarDetails } from "@/lib/cars/car-details";

const DETAILS_BLOB = /<!--car-details:[\s\S]*?-->/g;

/** Search cards price a trip from the tier table and show a tour title; nothing else in the blob. */
const SEARCH_DETAIL_KEYS = ["pricingTiers", "tourTitle"] as const;

/** Description text without the internal `<!--car-details:...-->` blob (safe for JSON-LD / meta). */
export function plainCarDescription(description: string | null | undefined): string {
  return String(description || "").replace(DETAILS_BLOB, "").trim();
}

/**
 * Keep the description the search list ships to the browser small. The full blob
 * (pick-up places, extra offers, specs) is ~7 KB per car and the list never reads it.
 */
export function slimSearchDescription(description: string | null | undefined): string {
  const raw = String(description || "");
  const details = parseCarDetails(raw);
  if (!details) return raw;
  const slim: Record<string, unknown> = {};
  for (const key of SEARCH_DETAIL_KEYS) {
    if (details[key] !== undefined) slim[key] = details[key];
  }
  const text = plainCarDescription(raw);
  const blob = `<!--car-details:${JSON.stringify(slim)}-->`;
  return text ? `${text}\n${blob}` : blob;
}
