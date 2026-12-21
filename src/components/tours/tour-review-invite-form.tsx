"use client";

import { useState } from "react";
import { tourUi } from "@/lib/tours/tour-ui";
import { tourApiError } from "@/lib/tours/tour-api-errors";
import {
  reviewCriterionLabel,
  TOUR_REVIEW_SCORES,
  type TourReviewScores,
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

export function TourReviewInviteForm({
  token,
  locale,
}: {
  token: string;
  locale: string;
}) {
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  const [comment, setComment] = useState("");
  const [scores, setScores] = useState<TourReviewScores>({
    scorePrice: 0,
    scoreService: 0,
    scoreOrganization: 0,
    scoreAccess: 0,
  });
  const [photos, setPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const upload = async (file: File) => {
    if (photos.length >= 6) {
      setError(tx("You can add up to 6 photos.", "შეგიძლიათ დაამატოთ მაქსიმუმ 6 ფოტო.", "Можно добавить не больше 6 фото."));
      return;
    }
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", file);
      const res = await fetch(`/api/tours/review/${encodeURIComponent(token)}/photos`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.url !== "string") {
        throw new Error(typeof data.error === "string" ? data.error : tx("Could not save the image", "სურათი ვერ შეინახა", "Не удалось сохранить изображение"));
      }
      setPhotos((prev) => [...prev, data.url].slice(0, 6));
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tx("Could not save the image", "სურათი ვერ შეინახა", "Не удалось сохранить изображение")));
    } finally {
      setUploading(false);
    }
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
      const res = await fetch(`/api/tours/review/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment, locale, photoUrls: photos, ...scores }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : tx("Could not save the review.", "შეფასება ვერ შეინახა.", "Не удалось сохранить отзыв."));
      setDone(true);
      setNotice(tx(
        "Thank you. The review will appear after it is checked.",
        "გმადლობთ. შეფასება გამოჩნდება შემოწმების შემდეგ.",
        "Спасибо. Отзыв появится после проверки.",
      ));
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tx("Could not save the review.", "შეფასება ვერ შეინახა.", "Не удалось сохранить отзыв.")));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return <p className="mt-6 text-sm font-semibold text-[#15803d]">{notice}</p>;
  }

  return (
    <form
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tx("Write a review", "დაწერეთ შეფასება", "Написать отзыв")}</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {CRITERIA.map((key) => (
          <ScorePicker
            key={key}
            label={reviewCriterionLabel(locale, key)}
            value={scores[key]}
            onChange={(value) => setScores((prev) => ({ ...prev, [key]: value }))}
          />
        ))}
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-xs font-bold text-slate-600">{tx("Comment", "კომენტარი", "Комментарий")}</span>
        <textarea className={fieldClass} rows={4} maxLength={1200} value={comment} onChange={(event) => setComment(event.target.value)} />
      </label>
      <div className="mt-3">
        <p className="mb-1 text-xs font-bold text-slate-600">{tx("Photos", "ფოტოები", "Фото")}</p>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="block w-full text-base"
          disabled={uploading || photos.length >= 6}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void upload(file);
          }}
        />
        {photos.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {photos.map((url) => (
              <li key={url} className="relative h-20 w-20 overflow-hidden rounded-lg bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  className="absolute right-1 top-1 rounded bg-black/70 px-1.5 text-xs font-bold text-white"
                  onClick={() => setPhotos((prev) => prev.filter((item) => item !== url))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
      <button
        type="submit"
        disabled={busy || uploading}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-extrabold text-white disabled:opacity-60 sm:w-auto"
      >
        {busy ? "…" : tx("Confirm", "დასტური", "Подтвердить")}
      </button>
    </form>
  );
}
