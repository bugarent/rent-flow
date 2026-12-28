/** Small top-bar payload so the cabinet switches render with the page. */
export type CabinetSwitchCountryRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  countryIso2: string;
  countryName: string;
  childPartnerId: string | null;
};

export type CabinetSwitchSeed = {
  parentPartnerId: string;
  activePartnerId: string;
  homeCountryIso2: string;
  countries: CabinetSwitchCountryRow[];
  tourLive: boolean;
  onTourCabinet: boolean;
};

export type CabinetSwitchChrome = {
  scope: string;
  seed: CabinetSwitchSeed | null;
  fresh: boolean;
  pending: Promise<CabinetSwitchSeed | null> | null;
};

export const CABINET_SWITCH_COOKIE = "rac-cabinet-switches";

/** Last switches seen for this login and cabinet, used when the database is slow. */
export function parseCabinetSwitchCookie(raw: string | undefined, scope: string): CabinetSwitchSeed | null {
  if (!raw || !scope) return null;
  try {
    const json = raw.startsWith("{") ? raw : decodeURIComponent(raw);
    const parsed = JSON.parse(json) as { scope?: string; seed?: CabinetSwitchSeed };
    const seed = parsed.seed;
    if (parsed.scope !== scope || !seed || typeof seed.parentPartnerId !== "string") return null;
    if (!Array.isArray(seed.countries)) return null;
    return seed;
  } catch {
    return null;
  }
}

export function rememberCabinetSwitch(scope: string, seed: CabinetSwitchSeed) {
  if (!scope) return;
  const value = encodeURIComponent(JSON.stringify({ scope, seed }));
  if (value.length > 3000) return;
  document.cookie = `${CABINET_SWITCH_COOKIE}=${value}; path=/partner-portal; max-age=604800; samesite=lax`;
}
