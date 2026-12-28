"use client";

import { useState } from "react";
import { Clock, Plus } from "lucide-react";
import { TourTimePicker } from "@/components/partner/tour-time-picker";
import { tourUi } from "@/lib/tours/tour-ui";
import { normalizeTourTimeslot } from "@/lib/tours/tour-booking-window";

function nextSuggestion(items: string[]) {
  const last = [...items].reverse().map(normalizeTourTimeslot).find(Boolean);
  if (!last) return "09:00";
  const taken = new Set(items.map(normalizeTourTimeslot));
  const hour = Number(last.slice(0, 2));
  for (let step = 1; step <= 24; step += 1) {
    const candidate = `${String((hour + step) % 24).padStart(2, "0")}:${last.slice(3, 5)}`;
    if (!taken.has(candidate)) return candidate;
  }
  return last;
}

export function TourTimesEditor({
  locale,
  items,
  onChange,
}: {
  locale: string;
  items: string[];
  onChange: (items: string[]) => void;
}) {
  // null = closed, -1 = adding a new time, otherwise the index being edited.
  const [target, setTarget] = useState<number | null>(null);
  const addLabel = tourUi(locale, "Add time", "დროის დამატება", "Добавить время");
  const editing = target !== null && target >= 0;

  return (
    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-base font-extrabold text-[#0b1f4b]">{tourUi(locale, "Times", "დროები", "Время")}</h2>
      {items.map((item, index) => (
        <div key={`time-${index}`} className="flex gap-2">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setTarget(index)}
            className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-start text-base text-slate-900 outline-none hover:border-[#5b4a8a] focus-visible:border-[#5b4a8a]"
          >
            <Clock className="h-4 w-4 shrink-0 text-slate-500" />
            <span className={`min-w-0 truncate tabular-nums ${item ? "" : "text-slate-400"}`}>
              {item || tourUi(locale, "Choose time", "აირჩიეთ დრო", "Выберите время")}
            </span>
          </button>
          <button
            type="button"
            aria-label={tourUi(locale, "Remove time", "დროის წაშლა", "Удалить время")}
            className="min-h-11 min-w-10 shrink-0 px-2 text-sm font-bold text-red-700"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        aria-haspopup="dialog"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm font-bold"
        onClick={() => setTarget(-1)}
      >
        <Plus className="h-4 w-4" />
        {addLabel}
      </button>

      {target !== null ? (
        <TourTimePicker
          locale={locale}
          initial={editing ? items[target] || "" : nextSuggestion(items)}
          editing={editing}
          taken={items.filter((_, i) => i !== target)}
          onClose={() => setTarget(null)}
          onConfirm={(time) => {
            onChange(editing ? items.map((item, i) => (i === target ? time : item)) : [...items, time]);
            setTarget(null);
          }}
        />
      ) : null}
    </section>
  );
}
