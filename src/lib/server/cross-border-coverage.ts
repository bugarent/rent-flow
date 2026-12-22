import "server-only";

import { findSearchPlace, normalizeLocationCode } from "@/lib/catalog/search-places";
import type { PartnerPlaceGroup } from "@/lib/server/partner-search-coverage";
import { listCrossBorderEnabledPartnerIds } from "@/lib/server/partner-extras-prefs-store";

function bareKey(raw: string | null | undefined) {
  return String(raw || "").trim().replace(/^file-partner-/, "");
}

/**
 * Car search coverage per partner. Without border crossing a partner's fleet is offered only in
 * the first country of personal info; the other countries stay saved but are not searchable.
 * With border crossing on, every operating country stays searchable.
 *
 * `countryOf` resolves a stored place code or location id to its ISO2 (unknown → undefined).
 */
export async function restrictGroupsToPrimaryCountry(
  groups: PartnerPlaceGroup[],
  countryOf: (code: string) => string | undefined,
): Promise<PartnerPlaceGroup[]> {
  let enabled: Set<string>;
  try {
    enabled = await listCrossBorderEnabledPartnerIds();
  } catch {
    // Unknown switch state must not hide anyone.
    return groups;
  }
  const resolve = (code: string) => {
    const norm = normalizeLocationCode(code || "").toUpperCase();
    const fromCatalog = countryOf(norm);
    if (fromCatalog) return fromCatalog.toUpperCase();
    return findSearchPlace(norm)?.countryIso2?.toUpperCase();
  };

  return groups.map((group) => {
    if (enabled.has(bareKey(group.partnerId)) || enabled.has(group.partnerId)) return group;
    const primary = group.primaryCountryIso2 || resolve(group.codes[0] || "");
    if (!primary) return group;
    const kept = group.codes.filter((code) => {
      const iso = resolve(code);
      return !iso || iso === primary;
    });
    // A primary country without any listed place must not erase the partner.
    return kept.length ? { ...group, codes: kept } : group;
  });
}
