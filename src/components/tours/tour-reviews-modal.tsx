"use client";

import { useEffect } from "react";
import { tourUi } from "@/lib/tours/tour-ui";
import { TourReviewsPanel } from "@/components/tours/tour-reviews-panel";
import type { PublicTourReview, TourReviewSummary } from "@/lib/tours/tour-review-types";

export function TourReviewsModal({
  open,
  locale,
  summary,
  reviews,
  onClose,
}: {
  open: boolean;
  locale: string;
  summary: TourReviewSummary;
  reviews: PublicTourReview[];
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <button type="button" className="absolute inset-0 cursor-default" aria-label={tx("Close", "დახურვა", "Закрыть")} onClick={onClose} />
      <div className="relative z-10 flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:max-h-[90dvh] sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-extrabold text-[#0b1f4b]">{tx("Ratings and comments", "შეფასებები და კომენტარები", "Оценки и комментарии")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 text-sm font-extrabold text-[#0b1f4b]"
          >
            {tx("Close", "დახურვა", "Закрыть")}
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <TourReviewsPanel locale={locale} summary={summary} reviews={reviews} />
        </div>
      </div>
    </div>
  );
}
