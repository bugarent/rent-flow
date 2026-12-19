import { uiText } from "@/lib/i18n/ui-text";
import {
  commentCountLabel,
  ratingCountLabel,
  reviewLevelLabel,
  type TourReviewCounts,
  type TourReviewSummary,
} from "@/lib/tours/tour-review-types";

export function TourReviewSummaryLine({
  locale,
  summary,
  onOpen,
}: {
  locale: string;
  summary: TourReviewSummary;
  onOpen?: () => void;
}) {
  const rated = summary.ratingCount > 0;
  const reviewsWord =
    locale === "ka"
      ? `${summary.ratingCount} შეფასება`
      : locale === "ru"
        ? ratingCountLabel(locale, summary.ratingCount)
        : summary.ratingCount === 1
          ? "1 review"
          : `${summary.ratingCount} reviews`;
  const body = (
    <>
      <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-md bg-[#003b95] px-1.5 text-sm font-extrabold text-white">
        {rated ? summary.averageScore.toFixed(1) : "—"}
      </span>
      <span className="text-sm font-extrabold text-[#0b1f4b]">
        {reviewLevelLabel(locale, summary.averageScore, summary.ratingCount)}
      </span>
      <span className="text-sm font-semibold text-[#006ce4]">
        · {reviewsWord} ›
      </span>
    </>
  );
  return (
    <div className="mt-3">
      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 text-left"
        >
          {body}
        </button>
      ) : (
        <p className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">{body}</p>
      )}
      <p className="mt-1 text-xs text-slate-500">
        {uiText(locale, "Score shown on a ten-point scale", "ქულა ნაჩვენებია 10-ბალიან სკალაზე", "Оценка показана по 10-балльной шкале")}
      </p>
    </div>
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
