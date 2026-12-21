"use client";

import { tourFill, tourUi } from "@/lib/tours/tour-ui";
import {
  TOUR_DAY_TEXT_MAX,
  TOUR_SUMMARY_MAX,
  clampTourText,
  tourScheduleDayLabel,
} from "@/lib/tours/tour-story";
import { cn } from "@/lib/utils";

const fieldClass =
  "w-full min-h-24 rounded-md border border-[#c5ced8] bg-white px-2.5 py-2 text-base leading-relaxed text-[#1f2937] outline-none transition placeholder:text-[#9aa3af] focus:border-[#5b4a8a] focus:ring-1 focus:ring-[#5b4a8a]/20 sm:min-h-20 sm:text-sm";

export function TourItinerarySection({
  locale,
  days,
  summary,
  maxDays,
  onDaysChange,
  onSummaryChange,
}: {
  locale: string;
  days: string[];
  summary: string;
  maxDays: number;
  onDaysChange: (days: string[]) => void;
  onSummaryChange: (summary: string) => void;
}) {
  const limit = Math.max(1, Math.min(30, maxDays));
  const canAdd = days.length < limit;
  const dayPlaceholder = tourUi(
    locale,
    "What is included in this day’s plan",
    "რა შედის ამ დღის განრიგში",
    "Что входит в программу этого дня",
  );
  const addLabel = tourUi(locale, "Add", "დამატება", "Добавить");
  const removeLabel = tourUi(locale, "Remove last day", "ბოლო დღის წაშლა", "Удалить последний день");
  const summaryLabel = tourUi(
    locale,
    "Short description (optional)",
    "მოკლე აღწერა (სურვილისამებრ)",
    "Краткое описание (по желанию)",
  );
  const summaryPlaceholder = tourUi(
    locale,
    "A short note about the tour",
    "ტურის მოკლე აღწერა",
    "Коротко о туре",
  );

  return (
    <div className="space-y-3">
      {days.map((text, index) => (
        <div key={index} className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <span className="inline-flex min-h-11 shrink-0 items-center rounded-md bg-slate-100 px-3 text-sm font-extrabold text-[#0b1f4b]">
            {tourScheduleDayLabel(locale, index + 1)}
          </span>
          <textarea
            className={fieldClass}
            value={text}
            maxLength={TOUR_DAY_TEXT_MAX}
            rows={3}
            placeholder={dayPlaceholder}
            onChange={(event) => {
              const next = [...days];
              next[index] = clampTourText(event.target.value, TOUR_DAY_TEXT_MAX);
              onDaysChange(next);
            }}
          />
        </div>
      ))}
      <p className="text-xs font-semibold text-slate-500">
        {tourFill(
          tourUi(
            locale,
            "You can add days up to the selected length ({limit}).",
            "დღეების დამატება შეგიძლიათ არჩეულ რაოდენობამდე ({limit}).",
            "Дни можно добавлять до выбранного количества ({limit}).",
          ),
          { limit },
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {canAdd ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#28a745] px-4 text-sm font-bold text-white hover:bg-[#218838]"
            onClick={() => onDaysChange([...days, ""])}
          >
            {addLabel}
          </button>
        ) : null}
        {days.length > 1 ? (
          <button
            type="button"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            onClick={() => onDaysChange(days.slice(0, -1))}
          >
            {removeLabel}
          </button>
        ) : null}
      </div>
      <label className="block min-w-0">
        <span className="mb-0.5 block text-[11px] font-semibold leading-tight text-[#3a4553]">
          {summaryLabel}
        </span>
        <textarea
          className={fieldClass}
          value={summary}
          maxLength={TOUR_SUMMARY_MAX}
          rows={3}
          placeholder={summaryPlaceholder}
          onChange={(event) => onSummaryChange(clampTourText(event.target.value, TOUR_SUMMARY_MAX))}
        />
      </label>
    </div>
  );
}
