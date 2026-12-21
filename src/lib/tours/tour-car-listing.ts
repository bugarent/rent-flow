/** True when a car-table row is a tour listing rather than a rental car. */
export function isTourCarDescription(description: string | null | undefined): boolean {
  const text = String(description || "");
  return text.includes('"listingKind":"tour"') || text.includes('"tourTitle":');
}
