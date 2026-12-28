"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { tourUi } from "@/lib/tours/tour-ui";
import { normalizeTourTimeslot } from "@/lib/tours/tour-booking-window";

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function cellClass(active: boolean) {
  return `min-h-10 rounded-lg text-sm font-bold tabular-nums transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
    active ? "bg-[#0b1f4b] text-white" : "bg-slate-100 text-slate-800 hover:bg-slate-200"
  }`;
}

export function TourTimePicker({
  locale,
  initial,
  editing = false,
  taken = [],
  heading,
  confirmLabel,
  isAvailable,
  unavailableNote,
  onConfirm,
  onClose,
}: {
  locale: string;
  initial: string;
  editing?: boolean;
  taken?: string[];
  heading?: string;
  confirmLabel?: string;
  isAvailable?: (time: string) => boolean;
  unavailableNote?: string;
  onConfirm: (time: string) => void;
  onClose: () => void;
}) {
  const start = normalizeTourTimeslot(initial) || "09:00";
  const [hour, setHour] = useState(Number(start.slice(0, 2)));
  const [minute, setMinute] = useState(Number(start.slice(3, 5)));
  const [minuteDraft, setMinuteDraft] = useState(pad2(Number(start.slice(3, 5))));
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const time = `${pad2(hour)}:${pad2(minute)}`;
  const duplicate = taken.some((slot) => normalizeTourTimeslot(slot) === time);
  const available = (h: number, m: number) => !isAvailable || isAvailable(`${pad2(h)}:${pad2(m)}`);
  const unavailable = !available(hour, minute);
  const pickHour = (value: number) => {
    setHour(value);
    if (available(value, minute)) return;
    const next = MINUTES.find((m) => available(value, m));
    if (next !== undefined) {
      pickMinute(next);
      return;
    }
    for (let m = 0; m < 60; m += 1) {
      if (available(value, m)) {
        pickMinute(m);
        return;
      }
    }
  };

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  const pickMinute = (value: number) => {
    setMinute(value);
    setMinuteDraft(pad2(value));
  };

  const title = heading || tourUi(locale, "Choose time", "დროის არჩევა", "Выбор времени");

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="mx-auto flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-[#0b1f4b]">{title}</h3>
            <p className="text-3xl font-extrabold tabular-nums text-[#0b1f4b]" aria-live="polite">
              {time}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tourUi(locale, "Close", "დახურვა", "Закрыть")}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
          <div>
            <p className="mb-2 text-xs font-bold text-slate-600">
              {tourUi(locale, "Hour (00–23)", "საათი (00–23)", "Час (00–23)")}
            </p>
            <div className="grid grid-cols-6 gap-1.5">
              {HOURS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={hour === value}
                  disabled={!available(value, 59)}
                  className={cellClass(hour === value)}
                  onClick={() => pickHour(value)}
                >
                  {pad2(value)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-600">{tourUi(locale, "Minute", "წუთი", "Минута")}</p>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                aria-label={tourUi(locale, "Exact minute", "ზუსტი წუთი", "Точная минута")}
                value={minuteDraft}
                onChange={(event) => {
                  const digits = event.target.value.replace(/\D/g, "").slice(0, 2);
                  const next = Math.min(59, Number(digits) || 0);
                  setMinute(next);
                  setMinuteDraft(Number(digits) > 59 ? "59" : digits);
                }}
                onBlur={() => setMinuteDraft(pad2(minute))}
                className="h-10 w-16 rounded-lg border border-slate-300 text-center text-base font-bold tabular-nums text-slate-900 outline-none focus:border-[#5b4a8a]"
              />
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {MINUTES.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={minute === value}
                  disabled={!available(hour, value)}
                  className={cellClass(minute === value)}
                  onClick={() => pickMinute(value)}
                >
                  {pad2(value)}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2 border-t border-slate-200 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {duplicate ? (
            <p className="text-sm font-semibold text-amber-700">
              {tourUi(locale, "This time is already added.", "ეს დრო უკვე დამატებულია.", "Это время уже добавлено.")}
            </p>
          ) : null}
          {unavailable && unavailableNote ? <p className="text-sm font-semibold text-amber-700">{unavailableNote}</p> : null}
          <button
            type="button"
            disabled={duplicate || unavailable}
            onClick={() => onConfirm(time)}
            className="min-h-11 w-full rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            {confirmLabel
              ? confirmLabel
              : editing
              ? tourUi(locale, "Save time", "დროის შენახვა", "Сохранить время")
              : tourUi(locale, "Add time", "დროის დამატება", "Добавить время")}{" "}
            {time}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
