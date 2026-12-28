"use client";

import { useState } from "react";
import { ChevronRight, Clock } from "lucide-react";
import { TourTimePicker } from "@/components/tours/tour-time-picker";
import { tourUi } from "@/lib/tours/tour-ui";
import { guestTourTimeslot, isTourSlotBookable, normalizeTourTimeslot } from "@/lib/tours/tour-booking-window";

export function TourGuestTimeChoice({
  locale,
  date,
  countryIso2,
  slots,
  value,
  onChange,
}: {
  locale: string;
  date: string;
  countryIso2: string;
  slots: string[];
  value: string;
  onChange: (time: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const chosen = normalizeTourTimeslot(value);
  const suggested = [...new Set(slots.map(guestTourTimeslot).filter(Boolean))];
  const custom = Boolean(chosen) && !suggested.includes(chosen);
  const heading = tourUi(locale, "Choose your preferred tour time", "აირჩიეთ ტურის სასურველი დრო", "Выберите удобное время тура");

  return (
    <div>
      <span className="mb-1 block text-xs font-bold text-slate-600">{tourUi(locale, "Time", "დრო", "Время")}</span>
      {suggested.length ? (
        <div className="mb-2 flex flex-wrap gap-2">
          {suggested.map((slot) => (
            <button
              key={slot}
              type="button"
              aria-pressed={chosen === slot}
              className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-bold tabular-nums ${
                chosen === slot ? "border-[#0b1f4b] bg-[#0b1f4b] text-white" : "border-slate-200 text-[#0b1f4b]"
              }`}
              onClick={() => onChange(slot)}
            >
              {slot}
            </button>
          ))}
        </div>
      ) : null}

      <button
        type="button"
        aria-haspopup="dialog"
        disabled={!date}
        onClick={() => setOpen(true)}
        className={`flex min-h-14 w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-start transition-colors disabled:opacity-50 ${
          custom
            ? "border-[#0b1f4b] bg-[#0b1f4b] text-white"
            : "border-[#1d6fe8] bg-blue-50 text-[#0b1f4b] hover:bg-blue-100"
        }`}
      >
        <span
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
            custom ? "bg-white/15 text-white" : "bg-[#1d6fe8] text-white"
          }`}
        >
          <Clock className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold leading-snug break-words">
            {custom ? tourUi(locale, "Your chosen time", "თქვენ მიერ არჩეული დრო", "Выбранное вами время") : heading}
          </span>
          <span className={`mt-0.5 block text-xs leading-snug break-words ${custom ? "text-white/80" : "text-slate-600"}`}>
            {custom
              ? tourUi(locale, "Tap to change", "შესაცვლელად დააჭირეთ", "Нажмите, чтобы изменить")
              : tourUi(
                  locale,
                  "You can set any start time that suits you.",
                  "დაწყების დროის არჩევა თავად შეგიძლიათ.",
                  "Вы можете сами выбрать время начала.",
                )}
          </span>
        </span>
        {custom ? <span className="shrink-0 text-lg font-extrabold tabular-nums">{chosen}</span> : null}
        <ChevronRight className="h-5 w-5 shrink-0 rtl:rotate-180" />
      </button>

      {open ? (
        <TourTimePicker
          locale={locale}
          initial={chosen}
          heading={heading}
          confirmLabel={tourUi(locale, "Select", "არჩევა", "Выбрать")}
          isAvailable={(time) => isTourSlotBookable(date, time, countryIso2)}
          unavailableNote={tourUi(
            locale,
            "Choose a date and time at least 24 hours from now.",
            "აირჩიეთ თარიღი და დრო მიმდინარე დროიდან მინიმუმ 24 საათის შემდეგ.",
            "Выберите дату и время не раньше чем через 24 часа.",
          )}
          onClose={() => setOpen(false)}
          onConfirm={(time) => {
            onChange(time);
            setOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
