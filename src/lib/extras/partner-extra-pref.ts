/** Shared cabinet-pref → listing rules (client + server). */

export type PartnerExtraPrefScope = {
  carIds?: string[];
  enabled?: boolean;
  forbidden?: boolean;
  added?: boolean;
};

/** Cabinet service is sellable On (not Forbidden, not Off, still on the partner list). */
export function partnerExtraIsOn(pref: PartnerExtraPrefScope | null | undefined): boolean {
  if (!pref) return false;
  if (pref.added === false) return false;
  if (pref.forbidden) return false;
  return Boolean(pref.enabled);
}

/**
 * Resolve which car ads an On pref should cover.
 * - omitted / empty carIds → every current car (default when turning On)
 * - non-empty carIds → only those cars (partner unchecked the rest)
 */
export function resolveOnExtraCarIds(
  pref: PartnerExtraPrefScope | null | undefined,
  allCarIds: string[],
): string[] {
  const fleet = [...new Set(allCarIds.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!partnerExtraIsOn(pref)) {
    return Array.isArray(pref?.carIds)
      ? [...new Set(pref!.carIds.map((id) => String(id || "").trim()).filter(Boolean))]
      : fleet;
  }
  if (!Array.isArray(pref?.carIds) || pref!.carIds.length === 0) return fleet;
  return [...new Set(pref!.carIds.map((id) => String(id || "").trim()).filter(Boolean))];
}

/**
 * Whether a cabinet pref should change a specific car listing.
 * - omitted carIds → all cars (legacy / On default)
 * - non-empty carIds → only those cars
 * - empty carIds + On → all cars (empty was a bug state; On means select-all by default)
 * - empty carIds + off/forbid → all cars (older saves left [] and listings stayed "on")
 */
export function partnerExtraPrefAppliesToCar(
  pref: PartnerExtraPrefScope,
  carId: string | null | undefined,
): boolean {
  const id = String(carId || "").trim();
  if (!id) return true;
  if (!pref.carIds) return true;
  if (pref.carIds.length === 0) {
    // Empty array used to mean "nobody" for On and broke priced extras.
    // Product rule: On/Off/Forbidden with [] apply fleet-wide; partners exclude
    // cars by saving a non-empty subset, not by clearing every checkbox.
    return true;
  }
  if (pref.carIds.includes(id)) return true;
  // File listings sometimes keep a bare id while prefs store `file-partner-…` (or the reverse).
  const bare = id.replace(/^file-partner-/, "");
  const prefixed = id.startsWith("file-partner-") ? id : `file-partner-${id}`;
  return pref.carIds.some((raw) => {
    const other = String(raw || "").trim();
    if (!other) return false;
    if (other === id || other === bare || other === prefixed) return true;
    const otherBare = other.replace(/^file-partner-/, "");
    return Boolean(bare) && otherBare === bare;
  });
}

/**
 * Cabinet On or Forbidden for this car → show on listing forms / customer offers.
 * Cabinet Off (or not on this car / removed from the partner list) → hide everywhere.
 */
export function partnerExtraOfferedOnListing(
  pref: PartnerExtraPrefScope | null | undefined,
  carId?: string | null,
): boolean {
  if (!pref) return false;
  if (pref.added === false) return false;
  if (!partnerExtraPrefAppliesToCar(pref, carId)) return false;
  if (pref.forbidden) return true;
  return pref.enabled !== false;
}
