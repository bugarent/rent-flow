"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, X } from "lucide-react";
import { TourClockDial } from "@/components/tours/tour-clock-dial";
import { tourUi } from "@/lib/tours/tour-ui";
import { normalizeTourTimeslot } from "@/lib/tours/tour-booking-window";

const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

function pad2(value: number) {
  return String(value).padStart(2, "0");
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
  const [mode, setMode] = useState<"hour" | "minute">("hour");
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
      setMinute(next);
      return;
    }
    for (let m = 0; m < 60; m += 1) {
      if (available(value, m)) {
        setMinute(m);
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

  const title = heading || tourUi(locale, "Choose time", "დროის არჩევა", "Выбор времени");
  const hourLabel = tourUi(locale, "Hour", "საათი", "Час");
  const minuteLabel = tourUi(locale, "Minute", "წუთი", "Минута");

  const segment = (kind: "hour" | "minute", value: number, label: string) => (
    <button
      type="button"
      aria-pressed={mode === kind}
      aria-label={`${label} ${pad2(value)}`}
      onClick={() => setMode(kind)}
      className={`flex w-24 flex-col items-center rounded-xl px-2 py-1.5 transition-colors ${
        mode === kind ? "bg-[#1d6fe8] text-white" : "bg-slate-100 text-[#0b1f4b] hover:bg-slate-200"
      }`}
    >
      <span className="text-4xl leading-none font-extrabold tabular-nums">{pad2(value)}</span>
      <span className={`mt-1 text-xs font-bold ${mode === kind ? "text-white/90" : "text-slate-500"}`}>{label}</span>
    </button>
  );

  const stepButton = "inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-[#0b1f4b] hover:bg-slate-200 disabled:opacity-35";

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
        className="mx-auto flex max-h-[95dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-3 px-4 pt-3">
          <h3 className="min-w-0 text-sm font-extrabold break-words text-[#0b1f4b]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={tourUi(locale, "Close", "დახურვა", "Закрыть")}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
          <div dir="ltr" className="flex items-center justify-center gap-2">
            {segment("hour", hour, hourLabel)}
            <span className="text-3xl font-extrabold text-[#0b1f4b]">:</span>
            {segment("minute", minute, minuteLabel)}
          </div>

          <TourClockDial
            mode={mode}
            value={mode === "hour" ? hour : minute}
            isDisabled={(value) => (mode === "hour" ? !available(value, 59) : !available(hour, value))}
            onPick={mode === "hour" ? pickHour : setMinute}
            onRelease={() => {
              if (mode === "hour") setMode("minute");
            }}
          />

          <div className="flex h-10 items-center justify-center gap-3">
            {mode === "minute" ? (
              <>
                <button
                  type="button"
                  aria-label={`${minuteLabel} −1`}
                  disabled={minute === 0 || !available(hour, minute - 1)}
                  onClick={() => setMinute(minute - 1)}
                  className={stepButton}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="text-xs font-bold text-slate-600">{tourUi(locale, "Exact minute", "ზუსტი წუთი", "Точная минута")}</span>
                <button
                  type="button"
                  aria-label={`${minuteLabel} +1`}
                  disabled={minute === 59 || !available(hour, minute + 1)}
                  onClick={() => setMinute(minute + 1)}
                  className={stepButton}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </>
            ) : (
              <p className="text-center text-xs font-semibold text-slate-500">
                {tourUi(locale, "Tap an hour on the clock", "დააჭირეთ საათზე სასურველ დროს", "Нажмите на нужный час на циферблате")}
              </p>
            )}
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
