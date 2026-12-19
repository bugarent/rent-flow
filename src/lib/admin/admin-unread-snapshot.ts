export const ADMIN_UNREAD_SNAPSHOT_EVENT = "rac-admin-unread-snapshot";

export type AdminUnreadSnapshot = {
  chat: number;
  bookings: number;
  refunds: number;
  moderation: number;
  partners: number;
  businessPartners: number;
  tourBookings: number;
};

const SNAPSHOT_WINDOW_KEY = "__racAdminUnreadSnapshot";

export function publishAdminUnreadSnapshot(snapshot: AdminUnreadSnapshot) {
  if (typeof window === "undefined") return;
  (window as Window & { [SNAPSHOT_WINDOW_KEY]?: AdminUnreadSnapshot })[SNAPSHOT_WINDOW_KEY] = snapshot;
  window.dispatchEvent(new CustomEvent(ADMIN_UNREAD_SNAPSHOT_EVENT, { detail: snapshot }));
}

export function readAdminUnreadSnapshot(): AdminUnreadSnapshot | null {
  if (typeof window === "undefined") return null;
  return (window as Window & { [SNAPSHOT_WINDOW_KEY]?: AdminUnreadSnapshot })[SNAPSHOT_WINDOW_KEY] ?? null;
}

export function adminUnreadTotal(snapshot: AdminUnreadSnapshot): number {
  return (
    snapshot.chat +
    snapshot.bookings +
    snapshot.refunds +
    snapshot.moderation +
    snapshot.partners +
    snapshot.businessPartners +
    snapshot.tourBookings
  );
}

export function adminUnreadInboxOpen(pathname: string, snapshot: AdminUnreadSnapshot): boolean {
  const on = (base: string) => pathname === base || pathname.startsWith(`${base}/`);
  if (
    (snapshot.chat || snapshot.bookings || snapshot.refunds || snapshot.tourBookings) &&
    (on("/admin505/bookings") || on("/admin505/tour-bookings"))
  ) {
    return true;
  }
  if (snapshot.moderation && on("/admin505/moderation")) return true;
  if (
    (snapshot.partners || snapshot.businessPartners) &&
    (on("/admin505/partners") || on("/admin505/business-partners"))
  ) {
    return true;
  }
  return adminUnreadTotal(snapshot) === 0;
}
