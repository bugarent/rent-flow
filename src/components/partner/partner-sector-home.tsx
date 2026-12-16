"use client";

import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { formatBusinessSectors } from "@/lib/partners/business-sectors";
import { cn } from "@/lib/utils";

/** Landing for tour/hotel cabinets that are not car-fleet portals. */
export function PartnerSectorHome({
  sectors,
  tourCode,
  hotelCode,
}: {
  sectors: PartnerBusinessSector[];
  tourCode?: string | null;
  hotelCode?: string | null;
}) {
  const { locale } = usePartnerLocale();
  const title =
    locale === "ka"
      ? "პარტნიორის კაბინეტი"
      : locale === "ru"
        ? "Кабинет партнёра"
        : "Partner cabinet";
  const body =
    locale === "ka"
      ? "ეს კაბინეტი განკუთვნილია არჩეული სფეროსთვის და არ ერევა ავტოპარკის პარტნიორების დაფას. სექციები ეტაპობრივად დაემატება."
      : locale === "ru"
        ? "Этот кабинет предназначен для выбранной сферы и не пересекается с автопарком. Разделы будут добавляться поэтапно."
        : "This cabinet is for your selected business area and stays separate from car-fleet partners. Sections will be added step by step.";

  return (
    <div className="mx-auto flex min-h-[70dvh] w-full max-w-3xl flex-col justify-center gap-4 px-4 py-10">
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
          {hotelCode ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 font-mono text-xs font-extrabold text-amber-950">
              {hotelCode}
            </span>
          ) : null}
        </div>
        <p className={cn("mt-4 text-sm leading-relaxed text-slate-600")}>{body}</p>
      </div>
    </div>
  );
}
