export const DIRECTORY_PARTNER_TABS = [
  "CARS",
  "TOUR",
  "REJECTED",
  "CUSTOMERS",
  /** @deprecated mapped to CARS */
  "COMPANY",
  /** @deprecated mapped to CARS */
  "PRIVATE",
  /** @deprecated hotel direction removed — mapped to CARS */
  "HOTEL",
] as const;

export type DirectoryPartnerTab = (typeof DIRECTORY_PARTNER_TABS)[number];

const ALLOWED = new Set<string>(DIRECTORY_PARTNER_TABS);

function normalizeTab(part: string): DirectoryPartnerTab | null {
  const upper = part.trim().toUpperCase();
  if (upper === "COMPANY" || upper === "PRIVATE" || upper === "CARS" || upper === "FLEET") {
    return "CARS";
  }
  if (upper === "TOUR" || upper === "TOURS") return "TOUR";
  // Former hotel partners appear under car partners.
  if (upper === "HOTEL" || upper === "HOTELS") return "CARS";
  if (upper === "REJECTED") return "REJECTED";
  if (upper === "CUSTOMERS") return "CUSTOMERS";
  return ALLOWED.has(upper) ? (upper as DirectoryPartnerTab) : null;
}

/** One or more directory pills. Empty or unknown values fall back to car partners. */
export function parseDirectoryPartnerTabs(raw: string | null | undefined): DirectoryPartnerTab[] {
  const parts = String(raw || "")
    .split(",")
    .map((part) => normalizeTab(part))
    .filter((part): part is DirectoryPartnerTab => Boolean(part));
  const unique = [...new Set(parts)].filter((tab) => tab !== "HOTEL");
  return unique.length ? unique : ["CARS"];
}

/** Back-link query. Unknown values are dropped and do not invent a default tab. */
export function directoryPartnerTabQuery(raw: string | null | undefined): string | null {
  const parts = String(raw || "")
    .split(",")
    .map((part) => normalizeTab(part))
    .filter((part): part is DirectoryPartnerTab => Boolean(part))
    .filter((tab) => tab !== "HOTEL" && tab !== "COMPANY" && tab !== "PRIVATE");
  const unique = [...new Set(parts)];
  return unique.length ? unique.map((part) => part.toLowerCase()).join(",") : null;
}
