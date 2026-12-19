"use client";

import { useMemo, useState } from "react";
import { uiLocaleTag, uiText } from "@/lib/i18n/ui-text";
import {
  commentCountLabel,
  ratingCountLabel,
  reviewCriterionLabel,
  TOUR_REVIEW_SCORE_MAX,
  TOUR_REVIEW_SCORES,
  TOUR_REVIEW_SCORES_DESC,
  type PublicTourReview,
  type TourReviewScores,
  type TourReviewSummary,
} from "@/lib/tours/tour-review-types";

const CRITERIA = ["scorePrice", "scoreService", "scoreOrganization", "scoreAccess"] as const;
const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#1d6fe8]";

function ScorePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (score: number) => void;
}) {
  return (
    <div className="min-w-0">
      <p className="mb-1 text-xs font-bold text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-1" role="group" aria-label={label}>
        {TOUR_REVIEW_SCORES.map((score) => (
          <button
            key={score}
            type="button"
            aria-pressed={value === score}
            onClick={() => onChange(score)}
            className={`inline-flex h-10 min-w-10 items-center justify-center rounded-lg border text-sm font-extrabold ${
              value === score ? "border-[#1d6fe8] bg-[#1d6fe8] text-white" : "border-slate-200 bg-white text-[#0b1f4b]"
            }`}
          >
            {score}
          </button>
        ))}
      </div>
    </div>
  );
}

function CriterionBar({ label, value }: { label: string; value: number }) {
  const width = Math.max(0, Math.min(100, (value / TOUR_REVIEW_SCORE_MAX) * 100));
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2 text-xs font-bold text-slate-600">
        <span className="min-w-0 break-words">{label}</span>
        <span className="shrink-0 text-[#0b1f4b]">{value > 0 ? value.toFixed(1) : "—"}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-amber-500" style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

export function TourReviewsPanel({
  slug,
  locale,
  summary,
  reviews,
}: {
  slug: string;
  locale: string;
  summary: TourReviewSummary;
  reviews: PublicTourReview[];
}) {
  const tx = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
  const [score, setScore] = useState("all");
  const [language, setLanguage] = useState("all");
  const [period, setPeriod] = useState("all");
  const [sort, setSort] = useState("newest");
  const [authorName, setAuthorName] = useState("");
  const [comment, setComment] = useState("");
  const [company, setCompany] = useState("");
  const [scores, setScores] = useState<TourReviewScores>({
    scorePrice: 0,
    scoreService: 0,
    scoreOrganization: 0,
    scoreAccess: 0,
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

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

  const setScorePart = (key: keyof TourReviewScores, value: number) => {
    setScores((prev) => ({ ...prev, [key]: value }));
  };

  const submit = async () => {
    setError("");
    setNotice("");
    if (CRITERIA.some((key) => scores[key] < 1)) {
      setError(tx("Score each part from 1 to 10.", "თითოეულ ნაწილს 1-დან 10-მდე ქულა მიეცით.", "Поставьте оценку от 1 до 10 по каждому пункту."));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tours/${encodeURIComponent(slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ authorName, comment, company, locale, ...scores }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        throw new Error(tx("This rating was just sent.", "ეს შეფასება ახლახან გაიგზავნა.", "Эта оценка только что отправлена."));
      }
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Could not save the review.");
      setAuthorName("");
      setComment("");
      setScores({ scorePrice: 0, scoreService: 0, scoreOrganization: 0, scoreAccess: 0 });
      setNotice(tx(
        "Thank you. The review will appear after it is checked.",
        "გმადლობთ. შეფასება გამოჩნდება შემოწმების შემდეგ.",
        "Спасибо. Отзыв появится после проверки.",
      ));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tx("Ratings and comments", "შეფასებები და კომენტარები", "Оценки и комментарии")}</h2>
      <p className="mt-1 text-sm text-slate-600">
        {ratingCountLabel(locale, summary.ratingCount)} · {commentCountLabel(locale, summary.commentCount)}
      </p>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CRITERIA.map((key) => (
          <CriterionBar key={key} label={reviewCriterionLabel(locale, key)} value={summary[key === "scorePrice" ? "avgPrice" : key === "scoreService" ? "avgService" : key === "scoreOrganization" ? "avgOrganization" : "avgAccess"]} />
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
                <option key={item} value={item}>{item === "ka" ? "ქართული" : item === "ru" ? "Русский" : "English"}</option>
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
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-sm font-extrabold text-amber-800">{review.scoreOverall.toFixed(1)}</span>
                <span className="text-sm font-extrabold text-[#0b1f4b]">
                  {review.authorName || tx("Guest", "სტუმარი", "Гость")}
                </span>
                <time className="text-xs font-semibold text-slate-500" dateTime={review.createdAt}>
                  {new Date(review.createdAt).toLocaleDateString(uiLocaleTag(locale), { day: "numeric", month: "short", year: "numeric" })}
                </time>
              </div>
              {review.comment ? <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">{review.comment}</p> : null}
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-6 border-t border-slate-200 pt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <h3 className="text-base font-extrabold text-[#0b1f4b]">{tx("Add a rating", "შეფასების დამატება", "Добавить оценку")}</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CRITERIA.map((key) => (
            <ScorePicker key={key} label={reviewCriterionLabel(locale, key)} value={scores[key]} onChange={(value) => setScorePart(key, value)} />
          ))}
        </div>
        <label className="mt-3 block">
          <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Name (optional)", "სახელი (არასავალდებულო)", "Имя (необязательно)")}</span>
          <input className={fieldClass} value={authorName} maxLength={60} onChange={(event) => setAuthorName(event.target.value)} />
        </label>
        <label className="mt-3 block">
          <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Comment (optional)", "კომენტარი (არასავალდებულო)", "Комментарий (необязательно)")}</span>
          <textarea className={fieldClass} rows={4} maxLength={1200} value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
        <label className="sr-only" aria-hidden>
          Company
          <input tabIndex={-1} autoComplete="off" value={company} onChange={(event) => setCompany(event.target.value)} />
        </label>
        {error ? <p className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
        {notice ? <p className="mt-3 text-sm font-semibold text-[#15803d]">{notice}</p> : null}
        <button type="submit" disabled={busy} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-extrabold text-white disabled:opacity-60">
          {busy ? "…" : tx("Send rating", "შეფასების გაგზავნა", "Отправить оценку")}
        </button>
      </form>
    </section>
  );
}
