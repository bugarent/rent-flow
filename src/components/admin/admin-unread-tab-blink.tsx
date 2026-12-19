"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { UnreadTabBlink } from "@/components/notifications/unread-tab-blink";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import {
  ADMIN_UNREAD_SNAPSHOT_EVENT,
  adminUnreadInboxOpen,
  adminUnreadTotal,
  readAdminUnreadSnapshot,
  type AdminUnreadSnapshot,
} from "@/lib/admin/admin-unread-snapshot";
import { pageIsAwayFromCabinet } from "@/lib/unread-tab-blink";
import { uiText } from "@/lib/i18n/ui-text";

const EMPTY: AdminUnreadSnapshot = {
  chat: 0,
  bookings: 0,
  refunds: 0,
  moderation: 0,
  partners: 0,
  businessPartners: 0,
  tourBookings: 0,
};

export function AdminUnreadTabBlink() {
  const pathname = usePathname() || "/admin505";
  const { locale } = useAdminLocale();
  const [snapshot, setSnapshot] = useState<AdminUnreadSnapshot>(EMPTY);
  const [away, setAway] = useState(false);

  useEffect(() => {
    const onSnapshot = (event: Event) => {
      const detail = (event as CustomEvent<AdminUnreadSnapshot>).detail;
      if (!detail) return;
      setSnapshot({
        chat: Number(detail.chat) || 0,
        bookings: Number(detail.bookings) || 0,
        refunds: Number(detail.refunds) || 0,
        moderation: Number(detail.moderation) || 0,
        partners: Number(detail.partners) || 0,
        businessPartners: Number(detail.businessPartners) || 0,
        tourBookings: Number(detail.tourBookings) || 0,
      });
    };
    const seeded = readAdminUnreadSnapshot();
    if (seeded) onSnapshot(new CustomEvent(ADMIN_UNREAD_SNAPSHOT_EVENT, { detail: seeded }));
    window.addEventListener(ADMIN_UNREAD_SNAPSHOT_EVENT, onSnapshot);
    return () => window.removeEventListener(ADMIN_UNREAD_SNAPSHOT_EVENT, onSnapshot);
  }, []);

  useEffect(() => {
    const syncAway = () => setAway(pageIsAwayFromCabinet());
    syncAway();
    document.addEventListener("visibilitychange", syncAway);
    window.addEventListener("focus", syncAway);
    window.addEventListener("blur", syncAway);
    window.addEventListener("pageshow", syncAway);
    return () => {
      document.removeEventListener("visibilitychange", syncAway);
      window.removeEventListener("focus", syncAway);
      window.removeEventListener("blur", syncAway);
      window.removeEventListener("pageshow", syncAway);
    };
  }, []);

  const unread = adminUnreadTotal(snapshot) > 0;
  const inboxOpen = adminUnreadInboxOpen(pathname, snapshot);
  const active = unread && (away || !inboxOpen);
  const alertTitle = uiText(
    locale,
    "🟡 New message...",
    "🟡 ახალი შეტყობინება...",
    "🟡 Новое сообщение...",
  );

  return <UnreadTabBlink active={active} alertTitle={alertTitle} />;
}
