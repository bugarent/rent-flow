"use client";

import { useMemo, useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiLocaleTag, uiText } from "@/lib/i18n/ui-text";
import {
  reviewCriterionLabel,
  TOUR_REVIEW_SCORE_MAX,
  TOUR_REVIEW_SCORES_DESC,
  type TourReviewAdminRow,
  type TourReviewOverview,
  type TourReviewScores,
  type TourReviewStatus,
  type TourReviewTourStat,
} from "@/lib/tours/tour-review-types";

const CRITERIA = ["scorePrice", "scoreService", "scoreOrganization", "scoreAccess"] as const;
const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900 outline-none focus:border-[#1d6fe8]";

type Payload = {
  overview: TourReviewOverview;
  tourStats: TourReviewTourStat[];
  reviews: TourReviewAdminRow[];
};

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-xs font-bold text-slate-500">{label}</p>
      <p className="mt-1 break-words text-xl font-extrabold text-[#0b1f4b]">{value}</p>
    </div>
  );
}

export function TourReviewsManager({
  initial,
  embedded = false,
}: {
  initial: Payload;
  embedded?: boolean;
}) {
  const { locale } = useAdminLocale();
  const tx = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState("all");
  const [tourSlug, setTourSlug] = useState(initial.tourStats[0]?.tourSlug || "");
  const [authorName, setAuthorName] = useState("");
  const [comment, setComment] = useState("");
  const [scores, setScores] = useState<TourReviewScores>({
    scorePrice: TOUR_REVIEW_SCORE_MAX,
    scoreService: TOUR_REVIEW_SCORE_MAX,
    scoreOrganization: TOUR_REVIEW_SCORE_MAX,
    scoreAccess: TOUR_REVIEW_SCORE_MAX,
  });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const visible = useMemo(
    () => data.reviews.filter((review) => status === "all" || review.status === status),
    [data.reviews, status],
  );

  const apply = async (path: string, init: RequestInit) => {
    setError("");
    const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json" } });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof body.error === "string" ? body.error : "Could not update reviews.");
    setData(body as Payload);
  };

  const changeStatus = async (id: string, next: TourReviewStatus) => {
    setBusy(id);
    try {
      await apply("/api/admin/tour-reviews", { method: "PATCH", body: JSON.stringify({ id, status: next }) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update reviews.");
    } finally {
      setBusy("");
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(tx("Delete this review?", "წაიშალოს ეს შეფასება?", "Удалить этот отзыв?"))) return;
    setBusy(id);
    try {
      await apply(`/api/admin/tour-reviews?id=${encodeURIComponent(id)}`, { method: "DELETE", body: "{}" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update reviews.");
    } finally {
      setBusy("");
    }
  };

  const add = async () => {
    setBusy("add");
    try {
      await apply("/api/admin/tour-reviews", {
        method: "POST",
        body: JSON.stringify({ tourSlug, authorName, comment, locale, status: "PUBLISHED", ...scores }),
      });
      setAuthorName("");
      setComment("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update reviews.");
    } finally {
      setBusy("");
    }
  };

  const statusLabel = (value: TourReviewStatus) => {
    if (value === "PUBLISHED") return tx("Published", "გამოქვეყნებული", "Опубликован");
    if (value === "HIDDEN") return tx("Hidden", "დამალული", "Скрыт");
    if (value === "REJECTED") return tx("Rejected", "უარყოფილი", "Отклонён");
    return tx("In review", "მოდერაციაზე", "На модерации");
  };

  return (
    <div className={embedded ? "w-full" : "mx-auto w-full max-w-6xl px-4 py-5 sm:py-6"}>
      {embedded ? (
        <h2 className="text-lg font-extrabold text-[#0b1f4b] sm:text-xl">
          {tx("Tour ratings and comments", "ტურების შეფასებები და კომენტარები", "Оценки и комментарии туров")}
        </h2>
      ) : (
        <h1 className="text-xl font-extrabold text-[#0b1f4b] sm:text-2xl">
          {tx("Tour ratings and comments", "ტურების შეფასებები და კომენტარები", "Оценки и комментарии туров")}
        </h1>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label={tx("Ratings", "შეფასებები", "Оценки")} value={String(data.overview.ratingCount)} />
        <StatCard label={tx("Comments", "კომენტარები", "Комментарии")} value={String(data.overview.commentCount)} />
        <StatCard label={tx("Average", "საშუალო", "Средняя")} value={data.overview.ratingCount ? data.overview.averageScore.toFixed(1) : "—"} />
        <StatCard label={tx("Waiting", "მოდერაციაზე", "На модерации")} value={String(data.overview.pendingCount)} />
        <StatCard label={tx("Rejected", "უარყოფილი", "Отклонённые")} value={String(data.overview.rejectedCount || 0)} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <StatCard label={reviewCriterionLabel(locale, "scorePrice")} value={data.overview.avgPrice ? data.overview.avgPrice.toFixed(1) : "—"} />
        <StatCard label={reviewCriterionLabel(locale, "scoreService")} value={data.overview.avgService ? data.overview.avgService.toFixed(1) : "—"} />
        <StatCard label={reviewCriterionLabel(locale, "scoreOrganization")} value={data.overview.avgOrganization ? data.overview.avgOrganization.toFixed(1) : "—"} />
        <StatCard label={reviewCriterionLabel(locale, "scoreAccess")} value={data.overview.avgAccess ? data.overview.avgAccess.toFixed(1) : "—"} />
      </div>

      <section className="mt-6">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{tx("By tour", "ტურების მიხედვით", "По турам")}</h2>
        <ul className="mt-3 space-y-2">
          {data.tourStats.map((tour) => (
            <li key={tour.tourSlug} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
              <p className="break-words text-sm font-extrabold text-[#0b1f4b]">{tour.tourTitle}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-slate-600">
                <span>{tx("Average", "საშუალო", "Средняя")} {tour.ratingCount ? tour.averageScore.toFixed(1) : "—"}</span>
                <span>{tour.ratingCount} {tx("ratings", "შეფასება", "оценок")}</span>
                <span>{tour.commentCount} {tx("comments", "კომენტარი", "коммент.")}</span>
                <span>{reviewCriterionLabel(locale, "scorePrice")} {tour.avgPrice ? tour.avgPrice.toFixed(1) : "—"}</span>
                <span>{reviewCriterionLabel(locale, "scoreService")} {tour.avgService ? tour.avgService.toFixed(1) : "—"}</span>
                <span>{reviewCriterionLabel(locale, "scoreOrganization")} {tour.avgOrganization ? tour.avgOrganization.toFixed(1) : "—"}</span>
                <span>{reviewCriterionLabel(locale, "scoreAccess")} {tour.avgAccess ? tour.avgAccess.toFixed(1) : "—"}</span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">{tx("Add a published rating", "გამოქვეყნებული შეფასების დამატება", "Добавить опубликованную оценку")}</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block min-w-0 sm:col-span-2">
            <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Tour", "ტური", "Тур")}</span>
            <select className={fieldClass} value={tourSlug} onChange={(event) => setTourSlug(event.target.value)}>
              {data.tourStats.map((tour) => (
                <option key={tour.tourSlug} value={tour.tourSlug}>{tour.tourTitle}</option>
              ))}
            </select>
          </label>
          {CRITERIA.map((key) => (
            <label key={key} className="block min-w-0">
              <span className="mb-1 block text-xs font-bold text-slate-600">{reviewCriterionLabel(locale, key)}</span>
              <select className={fieldClass} value={scores[key]} onChange={(event) => setScores((prev) => ({ ...prev, [key]: Number(event.target.value) }))}>
                {TOUR_REVIEW_SCORES_DESC.map((score) => (
                  <option key={score} value={score}>{score}</option>
                ))}
              </select>
            </label>
          ))}
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Name", "სახელი", "Имя")}</span>
            <input className={fieldClass} value={authorName} maxLength={60} onChange={(event) => setAuthorName(event.target.value)} />
          </label>
          <label className="block min-w-0 sm:col-span-2">
            <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Comment", "კომენტარი", "Комментарий")}</span>
            <textarea className={fieldClass} rows={3} maxLength={1200} value={comment} onChange={(event) => setComment(event.target.value)} />
          </label>
        </div>
        <button type="button" disabled={busy === "add" || !tourSlug} onClick={() => void add()} className="mt-3 inline-flex min-h-11 items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-60">
          {tx("Publish rating", "შეფასების გამოქვეყნება", "Опубликовать оценку")}
        </button>
      </section>

      <section className="mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-extrabold text-[#0b1f4b]">{tx("Manage comments", "კომენტარების მართვა", "Управление комментариями")}</h2>
          <label className="block min-w-0">
            <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Status", "სტატუსი", "Статус")}</span>
            <select className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="all">{tx("All", "ყველა", "Все")}</option>
              <option value="PENDING">{tx("In review", "მოდერაციაზე", "На модерации")}</option>
              <option value="PUBLISHED">{tx("Published", "გამოქვეყნებული", "Опубликованные")}</option>
              <option value="HIDDEN">{tx("Hidden", "დამალული", "Скрытые")}</option>
              <option value="REJECTED">{tx("Rejected", "უარყოფილი", "Отклонённые")}</option>
            </select>
          </label>
        </div>
        {error ? <p className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
        {visible.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-600">
            {tx("No reviews in this view.", "ამ ხედში შეფასება არ არის.", "В этом виде отзывов нет.")}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {visible.map((review) => (
              <li key={review.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-sm font-extrabold text-amber-800">{review.scoreOverall.toFixed(1)}</span>
                  <span className="text-sm font-extrabold text-[#0b1f4b]">{review.authorName || tx("Guest", "სტუმარი", "Гость")}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-600">{statusLabel(review.status)}</span>
                  <time className="text-xs font-semibold text-slate-500" dateTime={review.createdAt}>
                    {new Date(review.createdAt).toLocaleDateString(uiLocaleTag(locale), { day: "numeric", month: "short", year: "numeric" })}
                  </time>
                </div>
                <p className="mt-1 break-words text-xs font-bold text-slate-500">{review.tourTitle || review.tourSlug}</p>
                {review.comment ? <p className="mt-2 break-words text-sm leading-relaxed text-slate-700">{review.comment}</p> : null}
                {review.photoUrls?.length ? (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {review.photoUrls.map((url) => (
                      <li key={url} className="h-16 w-16 overflow-hidden rounded-lg bg-slate-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" className="h-full w-full object-cover" />
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {review.status !== "PUBLISHED" ? (
                    <button type="button" disabled={busy === review.id} onClick={() => void changeStatus(review.id, "PUBLISHED")} className="inline-flex min-h-10 items-center rounded-lg bg-[#15803d] px-3 text-xs font-extrabold text-white disabled:opacity-60">
                      {tx("Publish", "დადასტურება", "Одобрить")}
                    </button>
                  ) : null}
                  {review.status !== "REJECTED" ? (
                    <button type="button" disabled={busy === review.id} onClick={() => void changeStatus(review.id, "REJECTED")} className="inline-flex min-h-10 items-center rounded-lg border border-red-200 px-3 text-xs font-extrabold text-red-700 disabled:opacity-60">
                      {tx("Reject", "უარყოფა", "Отклонить")}
                    </button>
                  ) : null}
                  {review.status !== "HIDDEN" ? (
                    <button type="button" disabled={busy === review.id} onClick={() => void changeStatus(review.id, "HIDDEN")} className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-3 text-xs font-extrabold text-[#0b1f4b] disabled:opacity-60">
                      {tx("Hide", "დამალვა", "Скрыть")}
                    </button>
                  ) : null}
                  <button type="button" disabled={busy === review.id} onClick={() => void remove(review.id)} className="inline-flex min-h-10 items-center rounded-lg border border-red-200 px-3 text-xs font-extrabold text-red-700 disabled:opacity-60">
                    {tx("Delete", "წაშლა", "Удалить")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
