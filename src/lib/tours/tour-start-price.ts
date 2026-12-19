/** Split a tour start/transfer fee across the people on the booking. */
export function tourPeopleForStartPrice(minPeople: number | null | undefined, selectedPeople = 0) {
  if (selectedPeople > 0) return Math.max(1, Math.trunc(selectedPeople));
  if (minPeople && minPeople > 0) return Math.trunc(minPeople);
  return 1;
}

export function tourStartShareEur(startPriceEur: number, people: number) {
  const fee = Number(startPriceEur);
  if (!Number.isFinite(fee) || fee <= 0) return 0;
  const count = Math.max(1, Math.trunc(people) || 1);
  return Math.round((fee / count) * 100) / 100;
}

export function tourPerPersonWithStart(baseEur: number, startPriceEur: number, people: number) {
  const base = Number(baseEur);
  const safeBase = Number.isFinite(base) && base > 0 ? base : 0;
  return Math.round((safeBase + tourStartShareEur(startPriceEur, people)) * 100) / 100;
}

export function formatTourEuro(amount: number) {
  const rounded = Math.round(amount * 100) / 100;
  return Number.isInteger(rounded) ? `€${rounded}` : `€${rounded.toFixed(2)}`;
}
