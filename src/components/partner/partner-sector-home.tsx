"use client";

import { useState } from "react";
import Link from "next/link";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { usePartnerMoneyOptional } from "@/components/providers/partner-money-context";
import { formatPartnerAmount, partnerCurrencySymbol } from "@/lib/partners/pricing-currency";
import { CardImage } from "@/components/ui/site-image";
import { PARTNER_BASE } from "@/lib/routes";
import { tourPerPersonPriceLabel } from "@/lib/tours/tour-story";
import { tourUi } from "@/lib/tours/tour-ui";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { formatBusinessSectors } from "@/lib/partners/business-sectors";
import { cn } from "@/lib/utils";

type PartnerTourCard = {
  slug: string;
  title: string;
  summary: string;
  locationName: string;
  priceEur: number;
  durationLabel: string;
  imageUrl: string;
  imageAlt: string;
  moderationStatus?: string;
  rejectionNote?: string;
};

function tourCardTone(status: string | undefined) {
  const value = String(status || "APPROVED").toUpperCase();
  if (value === "REJECTED") {
    return {
      article: "border-red-400 bg-red-50",
      badge: "bg-red-600 text-white",
    };
  }
  if (value === "PENDING" || value === "PENDING_REMODERATION") {
    return {
      article: "border-amber-400 bg-amber-50",
      badge: "bg-amber-400 text-amber-950",
    };
  }
  return {
    article: "border-slate-200 bg-white",
    badge: "bg-emerald-100 text-emerald-800",
  };
}

function tourStatusLabel(locale: string, status: string | undefined) {
  const value = String(status || "APPROVED").toUpperCase();
  if (value === "REJECTED") {
    return tourUi(locale, "Rejected", "უარყოფილია", "Отклонён");
  }
  if (value === "PENDING_REMODERATION") {
    return tourUi(locale, "Change in review", "ცვლილება მოდერაციაზეა", "Изменение на модерации");
  }
  if (value === "PENDING") {
    return tourUi(locale, "In review", "მოდერაციაზეა", "На модерации");
  }
  return tourUi(locale, "Approved", "დამტკიცებულია", "Одобрен");
}

/** Landing for tour cabinets that are not car-fleet portals. */
export function PartnerSectorHome({
  sectors,
  tourCode,
  tours: initialTours,
}: {
  sectors: PartnerBusinessSector[];
  tourCode?: string | null;
  tours: PartnerTourCard[];
}) {
  const { locale } = usePartnerLocale();
  const [tours, setTours] = useState(initialTours);
  const money = usePartnerMoneyOptional();
  const title = tourUi(locale, "My tours", "ჩემი ტურები", "Мои туры");
  const body = tourUi(
    locale,
    "This cabinet is for your selected business area and stays separate from car-fleet partners. Sections will be added step by step.",
    "ეს კაბინეტი განკუთვნილია არჩეული სფეროსთვის და არ ერევა ავტოპარკის პარტნიორების დაფას. სექციები ეტაპობრივად დაემატება.",
    "Этот кабинет предназначен для выбранной сферы и не пересекается с автопарком. Разделы будут добавляться поэтапно.",
  );

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl overflow-x-clip bg-[#eef2f7] px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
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
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tours.map((tour) => {
              const price = money
                ? `${partnerCurrencySymbol(money.pricingCurrency)}${formatPartnerAmount(money.priceFromEur(tour.priceEur))}`
                : Number.isInteger(tour.priceEur) ? `€${tour.priceEur}` : `€${tour.priceEur.toFixed(2)}`;
              const tone = tourCardTone(tour.moderationStatus);
              return (
                <li key={tour.slug} className="min-w-0">
                  <article className={cn("flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border shadow-sm", tone.article)}>
                    <Link href={`${PARTNER_BASE}/tours/${tour.slug}/edit`} className="flex min-w-0 flex-1 flex-col">
                      <div className="relative aspect-[16/10] bg-slate-100">
                        <CardImage src={tour.imageUrl} alt={tour.imageAlt || tour.title} />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col p-3">
                        <span className={cn("mb-2 inline-flex w-fit rounded-full px-2 py-0.5 text-[11px] font-extrabold", tone.badge)}>
                          {tourStatusLabel(locale, tour.moderationStatus)}
                        </span>
                        <p className="text-base font-extrabold leading-snug text-[#0b1f4b]">{tour.title}</p>
                        {tour.summary ? (
                          <p className="mt-1 text-sm leading-relaxed text-slate-600">{tour.summary}</p>
                        ) : null}
                        {tour.moderationStatus === "REJECTED" && tour.rejectionNote ? (
                          <p className="mt-2 text-sm font-semibold leading-relaxed text-red-800">{tour.rejectionNote}</p>
                        ) : null}
                        <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-xs font-bold text-slate-500">
                          <span>{tour.durationLabel}</span>
                          <span className="text-[#15803d]">{tourPerPersonPriceLabel(locale, price)}</span>
                        </p>
                      </div>
                    </Link>
                    <div className="px-3 pb-3">
                      <button
                        type="button"
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-red-300 px-3 text-sm font-extrabold text-red-700"
                        onClick={() => {
                          const ok = window.confirm(
                            tourUi(locale, "Delete this tour?", "წავშალოთ ეს ტური?", "Удалить этот тур?"),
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
                        {tourUi(locale, "Delete", "წაშლა", "Удалить")}
                      </button>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
