/** Fleet partner request to activate a separate tours cabinet under the same login. */

export type TourCabinetStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type TourCabinetApplication = {
  id: string;
  parentPartnerId: string;
  parentEmail: string;
  parentCompanyName: string;
  status: TourCabinetStatus;
  /** False when the partner turns the approved offer off. Data stays on the child row. */
  enabled: boolean;
  childPartnerId: string | null;
  rejectionNote: string | null;
  unreadForAdmin: number;
  createdAt: string;
  updatedAt: string;
};

export function tourCabinetIsLive(row: TourCabinetApplication | null | undefined): boolean {
  return Boolean(row && row.status === "APPROVED" && row.enabled && row.childPartnerId);
}
