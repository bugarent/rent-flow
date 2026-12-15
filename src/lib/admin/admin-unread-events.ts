/** Browser event so admin nav badges refresh as soon as a moderation item changes. */

export const ADMIN_UNREAD_REFRESH_EVENT = "rac-admin-unread-refresh";

export function requestAdminUnreadRefresh() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ADMIN_UNREAD_REFRESH_EVENT));
}
