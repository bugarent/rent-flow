"use client";

import { tourUi, uiLocaleTag } from "@/lib/tours/tour-ui";
import type { TourReviewAdminRow } from "@/lib/tours/tour-review-types";

export function TourRejectedReviewsList({
  locale,
  reviews,
  emptyLabel,
}: {
  locale: string;
  reviews: TourReviewAdminRow[];
  emptyLabel?: string;
}) {
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  if (reviews.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
        {emptyLabel || tx("No rejected reviews.", "უარყოფილი შეფასება არ არის.", "Отклонённых отзывов нет.")}
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {reviews.map((review) => (
        <li key={review.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-md bg-[#003b95] px-1.5 text-sm font-extrabold text-white">
              {review.scoreOverall.toFixed(1)}
            </span>
            <span className="text-sm font-extrabold text-[#0b1f4b]">{review.authorName || tx("Guest", "სტუმარი", "Гость")}</span>
            <time className="text-xs font-semibold text-slate-500" dateTime={review.createdAt}>
              {new Date(review.createdAt).toLocaleDateString(uiLocaleTag(locale), { day: "numeric", month: "short", year: "numeric" })}
            </time>
          </div>
          <p className="mt-1 break-words text-xs font-bold text-slate-500">{review.tourTitle || review.tourSlug}</p>
          {review.comment ? <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">{review.comment}</p> : null}
          {review.photoUrls.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {review.photoUrls.map((url) => (
                <li key={url} className="h-16 w-16 overflow-hidden rounded-lg bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
