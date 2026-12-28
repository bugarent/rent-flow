"use client";

import { useEffect, useState } from "react";
import { CardImage } from "@/components/ui/site-image";
import type { AdminTourCard, FleetTourCabinetView } from "@/lib/admin/admin-tour-card";
import { uiText } from "@/lib/i18n/ui-text";

type Locale = Parameters<typeof uiText>[0];

/** Loads the tours cabinet of a car partner. Null when that partner has none switched on. */
export function useFleetTourCabinet(partnerId: string, enabled: boolean): FleetTourCabinetView | null {
  const [loaded, setLoaded] = useState<{ id: string; cabinet: FleetTourCabinetView | null } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch(`/api/admin/partners/${encodeURIComponent(partnerId)}/tour-cabinet`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { cabinet: null }))
      .then((data: { cabinet?: FleetTourCabinetView | null }) => {
        if (!cancelled) setLoaded({ id: partnerId, cabinet: data.cabinet || null });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [partnerId, enabled]);

  return enabled && loaded?.id === partnerId ? loaded.cabinet : null;
}

export function AdminPartnerTourCards({ tours, locale }: { tours: AdminTourCard[]; locale: Locale }) {
  if (tours.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {uiText(locale, "No active tours yet.", "აქტიური ტური ჯერ არ არის.", "Активных туров пока нет.")}
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tours.map((tour) => {
        const price = Number.isInteger(tour.priceEur) ? `€${tour.priceEur}` : `€${Number(tour.priceEur).toFixed(2)}`;
        const status = String(tour.moderationStatus || "APPROVED").toUpperCase();
        const pending = status === "PENDING" || status === "PENDING_REMODERATION";
        const rejected = status === "REJECTED";
        const publicHref = pending || rejected ? "" : `/tours/${tour.slug}`;
        return (
          <li key={tour.slug} className="min-w-0">
            <a
              href={publicHref || undefined}
              target={publicHref ? "_blank" : undefined}
              rel={publicHref ? "noreferrer" : undefined}
              className={`flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border shadow-sm ${
                rejected
                  ? "border-red-400 bg-red-50"
                  : pending
                    ? "border-amber-400 bg-amber-50"
                    : "border-slate-200 bg-white"
              }`}
            >
              <div className="relative aspect-[16/10] bg-slate-100">
                <CardImage src={tour.imageUrl} alt={tour.imageAlt || tour.title} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col p-3">
                <p className="line-clamp-2 break-words text-base font-extrabold leading-snug text-[#0b1f4b]">{tour.title}</p>
                {pending || rejected ? (
                  <p className={`mt-1 text-xs font-extrabold ${rejected ? "text-red-800" : "text-amber-900"}`}>
                    {rejected
                      ? uiText(locale, "Rejected", "უარყოფილია", "Отклонён")
                      : uiText(locale, "In review", "მოდერაციაზეა", "На модерации")}
                  </p>
                ) : null}
                <p className="mt-1 break-words text-sm text-slate-500">
                  {tour.locationName}
                  {tour.countryName ? `, ${tour.countryName}` : ""}
                </p>
                <p className="mt-auto pt-3 text-xs font-bold text-[#15803d]">
                  {tour.durationLabel} · {price}
                </p>
              </div>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
