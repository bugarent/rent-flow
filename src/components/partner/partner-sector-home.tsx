"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { PARTNER_BASE } from "@/lib/routes";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { formatBusinessSectors } from "@/lib/partners/business-sectors";
import { cn } from "@/lib/utils";

/** Landing for tour cabinets that are not car-fleet portals. */
export function PartnerSectorHome({
  sectors,
  tourCode,
}: {
  sectors: PartnerBusinessSector[];
  tourCode?: string | null;
}) {
  const { locale } = usePartnerLocale();
  const [tours, setTours] = useState<{ slug: string; title: string; locationName: string; priceEur: number; durationLabel: string }[]>([]);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/partner/tours", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { tours: [] }))
      .then((data) => {
        if (!cancelled && Array.isArray(data.tours)) setTours(data.tours);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);
  const title =
    locale === "ka" ? "ჩემი ტურები" : locale === "ru" ? "Мои туры" : "My tours";
  const body =
    locale === "ka"
      ? "ეს კაბინეტი განკუთვნილია არჩეული სფეროსთვის და არ ერევა ავტოპარკის პარტნიორების დაფას. სექციები ეტაპობრივად დაემატება."
      : locale === "ru"
        ? "Этот кабинет предназначен для выбранной сферы и не пересекается с автопарком. Разделы будут добавляться поэтапно."
        : "This cabinet is for your selected business area and stays separate from car-fleet partners. Sections will be added step by step.";

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <h1 className="text-2xl font-extrabold text-[#0b1f4b]">{title}</h1>
        <p className="mt-2 text-sm font-semibold text-slate-700">
          {formatBusinessSectors(sectors, locale)}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {tourCode ? (
            <span className="rounded-full bg-violet-100 px-3 py-1 font-mono text-xs font-extrabold text-violet-950">
              {tourCode}
            </span>
          ) : null}
        </div>
        <p className={cn("mt-4 text-sm leading-relaxed text-slate-600")}>{body}</p>
        {tours.length ? (
          <ul className="mt-4 space-y-2">
            {tours.map((tour) => (
              <li key={tour.slug} className="flex flex-col gap-2 rounded-xl border border-slate-200 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <Link
                  href={`${PARTNER_BASE}/tours/${tour.slug}/edit`}
                  className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span className="min-w-0 font-bold text-[#0b1f4b]">{tour.title}</span>
                  <span className="font-bold text-[#15803d]">€{tour.priceEur} · {tour.durationLabel}</span>
                </Link>
                <button
                  type="button"
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-extrabold text-red-700"
                  onClick={() => {
                    const ok = window.confirm(
                      locale === "ka" ? "წავშალოთ ეს ტური?" : locale === "ru" ? "Удалить этот тур?" : "Delete this tour?",
                    );
                    if (!ok) return;
                    void fetch("/api/partner/tours", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ slug: tour.slug }),
                    }).then((res) => {
                      if (res.ok) setTours((prev) => prev.filter((item) => item.slug !== tour.slug));
                    });
                  }}
                >
                  {locale === "ka" ? "წაშლა" : locale === "ru" ? "Удалить" : "Delete"}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
