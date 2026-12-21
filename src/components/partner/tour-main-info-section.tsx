"use client";

import { tourFill, tourUi } from "@/lib/tours/tour-ui";
import { cn } from "@/lib/utils";

export const TOUR_TITLE_MAX = 40;
export const TOUR_DAY_MAX = 30;

const fieldClass =
  "w-full min-h-11 rounded-md border border-[#c5ced8] bg-white px-2.5 py-2 text-base text-[#1f2937] outline-none transition placeholder:text-[#9aa3af] focus:border-[#5b4a8a] focus:ring-1 focus:ring-[#5b4a8a]/20 sm:min-h-10 sm:py-1.5 sm:text-sm";

export function clampTourTitle(value: string) {
  return Array.from(value).slice(0, TOUR_TITLE_MAX).join("");
}

export function tourDayLabel(locale: string, days: number) {
  if (locale === "ka") return `${days} დღიანი`;
  if (locale === "ru") {
    const n = days % 100;
    const n10 = n % 10;
    const word =
      n10 === 1 && n !== 11 ? "день" : n10 >= 2 && n10 <= 4 && (n < 12 || n > 14) ? "дня" : "дней";
    return `${days} ${word}`;
  }
  if (days === 1) return tourUi(locale, "1 day", "1 დღიანი", "1 день");
  return tourFill(tourUi(locale, "{n} days", "{n} დღიანი", "{n} дней"), { n: days });
}

export function readStoredTour(details: unknown, fallbackTitle: string) {
  const row =
    details && typeof details === "object" ? (details as Record<string, unknown>) : null;
  const daysNum = Number(row?.tourDays);
  const days =
    Number.isInteger(daysNum) && daysNum >= 1 && daysNum <= TOUR_DAY_MAX ? String(daysNum) : "1";
  const title = clampTourTitle(String(row?.tourTitle || fallbackTitle || ""));
  const isTourRecord = row?.listingKind === "tour" || Boolean(row?.tourTitle) || Boolean(row?.tourDays);
  return { isTourRecord, title, days };
}

export function TourMainInfoSection({
  locale,
  title,
  days,
  onTitleChange,
  onDaysChange,
  titleInvalid,
  daysInvalid,
}: {
  locale: string;
  title: string;
  days: string;
  onTitleChange: (value: string) => void;
  onDaysChange: (value: string) => void;
  titleInvalid?: boolean;
  daysInvalid?: boolean;
}) {
  const titleLabel = tourUi(locale, "Tour title", "ტურის სათაური", "Название тура");
  const daysLabel = tourUi(locale, "Number of days", "დღეების რაოდენობა", "Количество дней");
  const placeholder = tourUi(locale, "Tour title", "ტურის სათაური", "Название тура");
  const count = Array.from(title).length;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block min-w-0">
        <span className="mb-0.5 flex items-baseline justify-between gap-2 text-[11px] font-semibold leading-tight text-[#3a4553]">
          <span>
            {titleLabel}
            <span className="text-[#e11d48]"> *</span>
          </span>
          <span className={cn("text-xs font-semibold", count >= TOUR_TITLE_MAX ? "text-[#e11d48]" : "text-slate-500")}>
            {count}/{TOUR_TITLE_MAX}
          </span>
        </span>
        <input
          className={cn(fieldClass, titleInvalid && "border-red-500 ring-2 ring-red-200")}
          value={title}
          maxLength={TOUR_TITLE_MAX}
          onChange={(event) => onTitleChange(clampTourTitle(event.target.value))}
          placeholder={placeholder}
          autoComplete="off"
          required
          aria-invalid={titleInvalid || undefined}
        />
      </label>
      <label className="block min-w-0">
        <span className="mb-0.5 block text-[11px] font-semibold leading-tight text-[#3a4553]">
          {daysLabel}
          <span className="text-[#e11d48]"> *</span>
        </span>
        <select
          className={cn(fieldClass, daysInvalid && "border-red-500 ring-2 ring-red-200")}
          value={days}
          onChange={(event) => onDaysChange(event.target.value)}
          required
          aria-invalid={daysInvalid || undefined}
        >
          {Array.from({ length: TOUR_DAY_MAX }, (_, index) => {
            const day = index + 1;
            return (
              <option key={day} value={String(day)}>
                {tourDayLabel(locale, day)}
              </option>
            );
          })}
        </select>
      </label>
    </div>
  );
}
