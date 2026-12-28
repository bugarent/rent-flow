"use client";

import { ListingModerationActions } from "@/components/admin/listing-moderation-actions";
import type { AdminCarCard } from "@/lib/admin/admin-tour-card";
import { uiText } from "@/lib/i18n/ui-text";
import { BrandPhotoFallback } from "@/components/brand/brand-photo-fallback";
import { displayImageUrl } from "@/lib/media/display-image";
import { cn } from "@/lib/utils";

type Locale = Parameters<typeof uiText>[0];

/** Cars of the car cabinet linked to the tour partner being viewed. */
export function AdminPartnerLinkedCars({
  cars,
  locale,
  onChanged,
}: {
  cars: AdminCarCard[];
  locale: Locale;
  onChanged: () => void;
}) {
  if (cars.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        {uiText(locale, "No cars yet.", "მანქანა ჯერ არ არის.", "Автомобилей пока нет.")}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {cars.map((car) => {
        const awaiting = car.status === "PENDING" || car.status === "PENDING_REMODERATION";
        const approved = car.status === "APPROVED";
        const rejected = car.status === "REJECTED";
        return (
          <article
            key={car.id}
            className={cn(
              "flex flex-col gap-3 rounded-xl border-2 p-3 shadow-sm sm:flex-row sm:items-center",
              awaiting
                ? "border-amber-400 bg-amber-50"
                : approved
                  ? "border-emerald-500 bg-emerald-50"
                  : rejected
                    ? "border-orange-400 bg-orange-50"
                    : "border-slate-200 bg-white",
            )}
          >
            <div className="h-16 w-24 shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-slate-200">
              {car.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={displayImageUrl(car.photoUrl, 128)}
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <BrandPhotoFallback />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "text-xs font-extrabold uppercase tracking-wide",
                  awaiting
                    ? "text-amber-800"
                    : approved
                      ? "text-emerald-800"
                      : rejected
                        ? "text-orange-800"
                        : "text-slate-600",
                )}
              >
                {car.status}
              </p>
              <p className="break-words text-base font-extrabold text-[#0b1f4b]">
                {car.make} {car.model}
              </p>
              <p className="break-words text-sm font-semibold text-slate-700">
                {car.year} · {car.country || "—"} · {car.bodyType || "—"}
              </p>
            </div>
            <div className="shrink-0 sm:ms-auto">
              <ListingModerationActions carId={car.id} onDone={onChanged} />
            </div>
          </article>
        );
      })}
    </div>
  );
}
