"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { UnreadTabBlink } from "@/components/notifications/unread-tab-blink";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { PARTNER_BASE } from "@/lib/routes";
import { pageIsAwayFromCabinet } from "@/lib/unread-tab-blink";
import { uiText } from "@/lib/i18n/ui-text";
import { tourUi } from "@/lib/tours/tour-ui";
import { startSequentialPoll } from "@/lib/sequential-poll";

const TOUR_UNREAD_EVENT = "rac-tour-booking-unread";
const FLEET_UNREAD_EVENT = "rac-partner-booking-unread";

function tourInboxOpen(pathname: string) {
  return pathname === `${PARTNER_BASE}/bookings` || pathname.startsWith(`${PARTNER_BASE}/bookings/`);
}

function fleetInboxOpen(pathname: string) {
  return (
    pathname === PARTNER_BASE ||
    pathname === `${PARTNER_BASE}/` ||
    pathname === `${PARTNER_BASE}/bookings` ||
    pathname.startsWith(`${PARTNER_BASE}/bookings/`)
  );
}

export function PartnerUnreadTabBlink({
  initialPrimarySector = null,
}: {
  initialPrimarySector?: PartnerBusinessSector | null;
}) {
  const pathname = usePathname();
  const { locale } = usePartnerLocale();
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [away, setAway] = useState(false);
  const tourCabinet = initialPrimarySector === "tour";
  const fleetCabinet = initialPrimarySector === "fleet";

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (tourCabinet || initialPrimarySector == null) {
          const tourRes = await fetch("/api/partner/tour-bookings/unread", { cache: "no-store" });
          const tourData = (await tourRes.json().catch(() => ({}))) as { unreadTotal?: number };
          const tourUnread = tourRes.ok ? Number(tourData.unreadTotal) || 0 : 0;
          if (tourCabinet) {
            if (!cancelled) setUnreadTotal(tourUnread);
            return;
          }
          if (tourUnread > 0) {
            if (!cancelled) setUnreadTotal(tourUnread);
            return;
          }
        }
        if (fleetCabinet || initialPrimarySector == null) {
          const res = await fetch("/api/partners/bookings/update-read", { cache: "no-store" });
          const data = (await res.json().catch(() => ({}))) as { unreadTotal?: number };
          if (!cancelled && res.ok) setUnreadTotal(Number(data.unreadTotal) || 0);
        }
      } catch {
        /* ignore */
      }
    };
    // One request at a time, not restarted on page changes (see sequential-poll).
    const poll = startSequentialPoll(load, 6000);
    const onRefresh = () => poll.trigger();
    window.addEventListener(TOUR_UNREAD_EVENT, onRefresh);
    window.addEventListener(FLEET_UNREAD_EVENT, onRefresh);
    return () => {
      cancelled = true;
      poll.stop();
      window.removeEventListener(TOUR_UNREAD_EVENT, onRefresh);
      window.removeEventListener(FLEET_UNREAD_EVENT, onRefresh);
    };
  }, [tourCabinet, fleetCabinet, initialPrimarySector]);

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

  const inboxOpen = tourCabinet
    ? tourInboxOpen(pathname)
    : fleetCabinet
      ? fleetInboxOpen(pathname)
      : tourInboxOpen(pathname) || fleetInboxOpen(pathname);
  const active = unreadTotal > 0 && (away || !inboxOpen);
  const alertTitle = tourCabinet
    ? tourUi(locale, "🟡 New message...", "🟡 ახალი შეტყობინება...", "🟡 Новое сообщение...")
    : uiText(
        locale,
        "🟡 New message...",
        "🟡 ახალი შეტყობინება...",
        "🟡 Новое сообщение...",
      );

  return <UnreadTabBlink active={active} alertTitle={alertTitle} />;
}
