"use client";

import { useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export type AdminPillTab = {
  href: string;
  label: string;
  active?: boolean;
  /** Unread / pending count — tab turns yellow and shows the number. */
  badge?: number;
};

export function AdminPillTabs({ tabs }: { tabs: AdminPillTab[] }) {
  // The page behind a tab loads from the server, so the route (and `active`) lags the click.
  // Highlight the clicked tab at once and drop the old one; reset when the route catches up.
  const routeActiveHref = tabs.find((tab) => tab.active)?.href ?? "";
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [seenActiveHref, setSeenActiveHref] = useState(routeActiveHref);
  if (seenActiveHref !== routeActiveHref) {
    setSeenActiveHref(routeActiveHref);
    setPendingHref(null);
  }

  return (
    <div className="mb-4 flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const badge = Math.max(0, Math.floor(Number(tab.badge) || 0));
        const hasUnread = badge > 0;
        const active = pendingHref ? tab.href === pendingHref : Boolean(tab.active);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            onClick={() => setPendingHref(tab.href)}
            className={cn(
              "relative inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition sm:min-h-0 sm:py-2",
              hasUnread
                ? "border border-amber-500 bg-amber-400 font-extrabold text-[#0b1f4b]"
                : active
                  ? "bg-[#0b1f4b] text-white"
                  : "border bg-white text-slate-600 hover:bg-slate-50",
              hasUnread && active && "ring-2 ring-[#0b1f4b]/30",
            )}
          >
            {tab.label}
            {hasUnread ? (
              <span className="rounded-full bg-[#0b1f4b] px-1.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                {badge > 99 ? "99+" : badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </div>
  );
}
