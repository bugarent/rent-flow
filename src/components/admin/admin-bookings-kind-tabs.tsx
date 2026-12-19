"use client";

import { useEffect, useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { AdminPillTabs } from "@/components/admin/admin-pill-tabs";
import { ADMIN_BASE } from "@/lib/routes";

export function AdminBookingsKindTabs({ kind }: { kind: "cars" | "tours" }) {
  const { locale } = useAdminLocale();
  const [carBadge, setCarBadge] = useState(0);
  const [tourBadge, setTourBadge] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [bookingRes, chatRes, refundRes, tourRes] = await Promise.all([
          fetch("/api/admin/bookings/unread", { cache: "no-store" }),
          fetch("/api/admin/custom-booking/unread", { cache: "no-store" }),
          fetch("/api/admin/bookings/refunds?status=PENDING", { cache: "no-store" }),
          fetch("/api/admin/tour-bookings/unread", { cache: "no-store" }),
        ]);
        const bookingData = await bookingRes.json().catch(() => ({}));
        const chatData = await chatRes.json().catch(() => ({}));
        const refundData = await refundRes.json().catch(() => ({}));
        const tourData = await tourRes.json().catch(() => ({}));
        if (cancelled) return;
        const refunds = refundRes.ok
          ? Number(refundData.unreadTotal) ||
            (Array.isArray(refundData.refunds)
              ? refundData.refunds.filter(
                  (r: { unreadByAdmin?: boolean; status?: string }) =>
                    r.status === "PENDING" && r.unreadByAdmin !== false,
                ).length
              : 0)
          : 0;
        setCarBadge(
          (bookingRes.ok ? Number(bookingData.unreadTotal) || 0 : 0) +
            (chatRes.ok ? Number(chatData.unreadTotal) || 0 : 0) +
            refunds,
        );
        setTourBadge(tourRes.ok ? Number(tourData.unreadTotal) || 0 : 0);
      } catch {
        /* ignore */
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [kind]);

  return (
    <AdminPillTabs
      tabs={[
        {
          href: `${ADMIN_BASE}/bookings`,
          label: uiText(locale, "Car bookings", "მანქანების ჯავშნები", "Брони автомобилей"),
          active: kind === "cars",
          badge: carBadge,
        },
        {
          href: `${ADMIN_BASE}/bookings?kind=tours`,
          label: uiText(locale, "Tour bookings", "ტურების ჯავშნები", "Брони туров"),
          active: kind === "tours",
          badge: tourBadge,
        },
      ]}
    />
  );
}
