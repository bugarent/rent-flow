import { uiText } from "@/lib/i18n/ui-text";
import {
  commentCountLabel,
  ratingCountLabel,
  reviewLevelLabel,
  type TourReviewCounts,
  type TourReviewSummary,
} from "@/lib/tours/tour-review-types";

export function TourReviewSummaryLine({ locale, summary }: { locale: string; summary: TourReviewSummary }) {
  const rated = summary.ratingCount > 0;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-[#0b1f4b]">
      <span className="inline-flex min-h-8 items-center rounded-full bg-amber-50 px-2.5 text-amber-800">
        {rated ? summary.averageScore.toFixed(1) : "—"}
      </span>
      <span>{reviewLevelLabel(locale, summary.averageScore, summary.ratingCount)}</span>
      <span className="font-semibold text-slate-600">{ratingCountLabel(locale, summary.ratingCount)}</span>
      <span className="font-semibold text-slate-600">{commentCountLabel(locale, summary.commentCount)}</span>
    </p>
  );
}

export function TourReviewCountLine({
  locale,
  reviews,
  className = "",
}: {
  locale: string;
  reviews?: TourReviewCounts;
  className?: string;
}) {
  if (!reviews || reviews.ratingCount <= 0) return null;
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold ${className}`}>
      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-amber-800">{reviews.averageScore.toFixed(1)}</span>
      <span className="text-[#0b1f4b]">{ratingCountLabel(locale, reviews.ratingCount)}</span>
      <span className="text-slate-500">{commentCountLabel(locale, reviews.commentCount)}</span>
    </p>
  );
}

export function tourReviewPageLine(locale: string, reviews?: TourReviewCounts) {
  if (!reviews || reviews.ratingCount <= 0) return "";
  return uiText(
    locale,
    `${reviews.averageScore.toFixed(1)} average · ${ratingCountLabel(locale, reviews.ratingCount)} · ${commentCountLabel(locale, reviews.commentCount)}`,
    `საშუალო ${reviews.averageScore.toFixed(1)} · ${ratingCountLabel(locale, reviews.ratingCount)} · ${commentCountLabel(locale, reviews.commentCount)}`,
    `Средняя ${reviews.averageScore.toFixed(1)} · ${ratingCountLabel(locale, reviews.ratingCount)} · ${commentCountLabel(locale, reviews.commentCount)}`,
  );
}
