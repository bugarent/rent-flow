import "server-only";

import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import type { AdminPartnerRow } from "@/lib/server/admin-partner-rows";
import { loadTourPartnerLinks } from "@/lib/server/load-admin-tours";
import { listTourCabinetApplications } from "@/lib/server/partner-tour-cabinets-store";

export type TourDirectoryRow = AdminPartnerRow & {
  fleetLink?: { id: string; code: string } | null;
};

/** Adds the car partner number to tour partners whose car and tour cabinets are both active. */
export async function withFleetLinks(
  tourRows: AdminPartnerRow[],
  allRows: AdminPartnerRow[],
): Promise<TourDirectoryRow[]> {
  const [links, cabinets] = await Promise.all([
    loadTourPartnerLinks(),
    listTourCabinetApplications().catch(() => []),
  ]);
  const byId = new Map(allRows.map((row) => [row.id, row]));
  const cabinetByChild = new Map(
    cabinets.filter((row) => row.childPartnerId).map((row) => [row.childPartnerId as string, row]),
  );

  return tourRows.map((row) => {
    if (!row.tourCode || !partnerCanAccessPortal(row.status)) return row;
    const link = links.resolve(row.id, row.tourCode);
    if (!link?.fleetCode || !link.fleetDetailId) return row;
    const fleet = byId.get(link.fleetDetailId);
    if (!fleet || !partnerCanAccessPortal(fleet.status)) return row;
    const cabinet = cabinetByChild.get(row.id);
    if (cabinet && !tourCabinetIsLive(cabinet)) return row;
    const code = link.fleetCode;
    return {
      ...row,
      fleetLink: { id: fleet.id, code },
      searchText: row.searchText.includes(code.toLowerCase()) ? row.searchText : `${row.searchText} ${code.toLowerCase()}`,
    };
  });
}
