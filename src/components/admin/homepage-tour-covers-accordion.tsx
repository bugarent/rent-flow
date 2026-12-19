"use client";

import { useEffect, useRef } from "react";
import { ChevronDown } from "lucide-react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { TourPlaceCoversManager } from "@/components/admin/tour-place-covers-manager";
import type { TourCoverPlace } from "@/lib/tours/tour-place-covers";

export function HomepageTourCoversAccordion({
  places,
  defaultOpen = false,
}: {
  places: TourCoverPlace[];
  defaultOpen?: boolean;
}) {
  const { locale } = useAdminLocale();
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const title = uiText(locale, "Tour covers", "ტურების ყდები", "Обложки туров");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const shouldOpen = defaultOpen || window.location.hash === "#tour-covers";
    if (shouldOpen && detailsRef.current) {
      detailsRef.current.open = true;
      detailsRef.current.scrollIntoView({ block: "start" });
    }
  }, [defaultOpen]);

  return (
    <section id="tour-covers" className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <details ref={detailsRef} className="group" open={defaultOpen || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 py-3 sm:px-4 [&::-webkit-details-marker]:hidden">
          <h2 className="min-w-0 flex-1 text-base font-extrabold text-[#0b1f4b]">{title}</h2>
          <span className="shrink-0 rounded-md bg-[#0b1f4b] px-1.5 py-0.5 text-xs font-extrabold tabular-nums text-white">
            {places.length}
          </span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="border-t border-slate-100 px-3 pb-3 pt-3 sm:px-4 sm:pb-4">
          <TourPlaceCoversManager places={places} embedded />
        </div>
      </details>
    </section>
  );
}
