"use client";

import { useMemo, useState } from "react";
import { tourUi, uiLocaleTag } from "@/lib/tours/tour-ui";
import {
  commentCountLabel,
  ratingCountLabel,
  reviewCriterionLabel,
  reviewLevelLabel,
  TOUR_REVIEW_SCORE_MAX,
  TOUR_REVIEW_SCORES_DESC,
  type PublicTourReview,
  type TourReviewSummary,
} from "@/lib/tours/tour-review-types";

const CRITERIA = ["scorePrice", "scoreService", "scoreOrganization", "scoreAccess"] as const;
const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#1d6fe8]";

function CriterionBar({ label, value }: { label: string; value: number }) {
  const width = Math.max(0, Math.min(100, (value / TOUR_REVIEW_SCORE_MAX) * 100));
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
        <span className="min-w-0 break-words">{label}</span>
        <span className="shrink-0 text-[#0b1f4b]">{value > 0 ? value.toFixed(1) : "—"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#003b95]" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export function TourReviewsPanel({
  locale,
  summary,
  reviews,
}: {
  locale: string;
  summary: TourReviewSummary;
  reviews: PublicTourReview[];
}) {
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  const [score, setScore] = useState("all");
  const [language, setLanguage] = useState("all");
  const [period, setPeriod] = useState("all");
  const [sort, setSort] = useState("newest");

  const languages = useMemo(
    () => [...new Set(reviews.map((review) => review.locale).filter(Boolean))],
    [reviews],
  );

  const visible = useMemo(() => {
    const now = Date.now();
    const periodMs = period === "30" ? 30 : period === "180" ? 180 : period === "365" ? 365 : 0;
    const list = reviews.filter((review) => {
      if (score !== "all" && Math.round(review.scoreOverall) !== Number(score)) return false;
      if (language !== "all" && review.locale !== language) return false;
      if (periodMs && now - new Date(review.createdAt).getTime() > periodMs * 24 * 60 * 60 * 1000) return false;
      return true;
    });
    list.sort((a, b) => {
      if (sort === "oldest") return a.createdAt.localeCompare(b.createdAt);
      if (sort === "highest") return b.scoreOverall - a.scoreOverall || b.createdAt.localeCompare(a.createdAt);
      if (sort === "lowest") return a.scoreOverall - b.scoreOverall || b.createdAt.localeCompare(a.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
    return list;
  }, [language, period, reviews, score, sort]);

  return (
    <section className="min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="inline-flex h-10 min-w-10 items-center justify-center rounded-md bg-[#003b95] px-2 text-lg font-extrabold text-white">
          {summary.ratingCount > 0 ? summary.averageScore.toFixed(1) : "—"}
        </span>
        <div className="min-w-0">
          <p className="text-base font-extrabold text-[#0b1f4b]">
            {reviewLevelLabel(locale, summary.averageScore, summary.ratingCount)}
          </p>
          <p className="text-sm font-semibold text-slate-600">
            {ratingCountLabel(locale, summary.ratingCount)} · {commentCountLabel(locale, summary.commentCount)}
          </p>
        </div>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {tx("Score shown on a ten-point scale", "ქულა ნაჩვენებია 10-ბალიან სკალაზე", "Оценка показана по 10-балльной шкале")}
      </p>

      <h3 className="mt-5 text-sm font-extrabold text-[#0b1f4b]">{tx("User ratings", "მომხმარებლის შეფასებები", "Оценки гостей")}</h3>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CRITERIA.map((key) => (
          <CriterionBar
            key={key}
            label={reviewCriterionLabel(locale, key)}
            value={summary[key === "scorePrice" ? "avgPrice" : key === "scoreService" ? "avgService" : key === "scoreOrganization" ? "avgOrganization" : "avgAccess"]}
          />
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Score", "ქულა", "Оценка")}</span>
          <select className={fieldClass} value={score} onChange={(event) => setScore(event.target.value)}>
            <option value="all">{tx("All scores", "ყველა ქულა", "Все оценки")}</option>
            {TOUR_REVIEW_SCORES_DESC.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </label>
        {languages.length > 1 ? (
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Language", "ენა", "Язык")}</span>
            <select className={fieldClass} value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="all">{tx("All languages", "ყველა ენა", "Все языки")}</option>
              {languages.map((item) => (
                <option key={item} value={item}>{item === "ka" ? "ქართული" : item === "ru" ? "Русский" : item === "en" ? "English" : item}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Period", "პერიოდი", "Период")}</span>
          <select className={fieldClass} value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="all">{tx("All time", "მთელი დრო", "За всё время")}</option>
            <option value="30">{tx("Last 30 days", "ბოლო 30 დღე", "Последние 30 дней")}</option>
            <option value="180">{tx("Last 6 months", "ბოლო 6 თვე", "Последние 6 месяцев")}</option>
            <option value="365">{tx("Last year", "ბოლო წელი", "Последний год")}</option>
          </select>
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Sort", "სორტირება", "Сортировка")}</span>
          <select className={fieldClass} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">{tx("Newest", "უახლესი", "Сначала новые")}</option>
            <option value="oldest">{tx("Oldest", "უძველესი", "Сначала старые")}</option>
            <option value="highest">{tx("Highest score", "უმაღლესი ქულა", "Выше оценка")}</option>
            <option value="lowest">{tx("Lowest score", "ყველაზე დაბალი ქულა", "Ниже оценка")}</option>
          </select>
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
          {tx("No published comments match these filters.", "ამ ფილტრს გამოქვეყნებული კომენტარი არ ემთხვევა.", "Нет опубликованных комментариев по этим фильтрам.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((review) => (
            <li key={review.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-md bg-[#003b95] px-1.5 text-sm font-extrabold text-white">
                  {review.scoreOverall.toFixed(1)}
                </span>
                <span className="text-sm font-extrabold text-[#0b1f4b]">
                  {review.authorName || tx("Guest", "სტუმარი", "Гость")}
                </span>
                <time className="text-xs font-semibold text-slate-500" dateTime={review.createdAt}>
                  {new Date(review.createdAt).toLocaleDateString(uiLocaleTag(locale), { day: "numeric", month: "short", year: "numeric" })}
                </time>
              </div>
              {review.comment ? <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">{review.comment}</p> : null}
              {review.photoUrls.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {review.photoUrls.map((url) => (
                    <li key={url} className="h-20 w-20 overflow-hidden rounded-lg bg-slate-100 sm:h-24 sm:w-24">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
