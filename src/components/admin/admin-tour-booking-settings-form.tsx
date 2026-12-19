"use client";

import { useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { DEPOSIT_MAX_PERCENT, DEPOSIT_MIN_PERCENT } from "@/lib/brand";

function phrase(locale: string, en: string, ka: string, ru: string) {
  if (locale === "ka") return ka;
  if (locale === "ru") return ru;
  return en;
}

export function AdminTourBookingSettingsForm({
  depositPercent,
  siteDiscountPercent,
}: {
  depositPercent: number;
  siteDiscountPercent: number;
}) {
  const { locale } = useAdminLocale();
  const [deposit, setDeposit] = useState(depositPercent);
  const [discount, setDiscount] = useState(siteDiscountPercent);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/admin/tour-booking-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ depositPercent: deposit, siteDiscountPercent: discount }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        depositPercent?: number;
        siteDiscountPercent?: number;
      };
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (typeof data.depositPercent === "number") setDeposit(data.depositPercent);
      if (typeof data.siteDiscountPercent === "number") setDiscount(data.siteDiscountPercent);
      setMessage(phrase(locale, "Tour booking percents saved.", "ტურის ჯავშნის პროცენტები შენახულია.", "Проценты брони тура сохранены."));
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <p className="text-sm leading-relaxed text-slate-600">
        {phrase(
          locale,
          "These percents apply only to tour bookings. Car booking percents stay on the form above.",
          "ეს პროცენტები მოქმედებს მხოლოდ ტურის ჯავშნებზე. მანქანის ჯავშნის პროცენტები ზემოთა ფორმაში რჩება.",
          "Эти проценты действуют только для броней туров. Проценты аренды авто остаются в форме выше.",
        )}
      </p>
      <label className="block text-sm font-semibold">
        {phrase(
          locale,
          `Tour online payment percent (${DEPOSIT_MIN_PERCENT}–${DEPOSIT_MAX_PERCENT})`,
          `ტურის ონლაინ გადახდის პროცენტი (${DEPOSIT_MIN_PERCENT}–${DEPOSIT_MAX_PERCENT})`,
          `Процент онлайн-оплаты тура (${DEPOSIT_MIN_PERCENT}–${DEPOSIT_MAX_PERCENT})`,
        )}
        <input
          type="number"
          inputMode="numeric"
          min={DEPOSIT_MIN_PERCENT}
          max={DEPOSIT_MAX_PERCENT}
          step={1}
          value={deposit}
          onChange={(event) => {
            const next = Math.trunc(Number(event.target.value) || 0);
            setDeposit(next);
            if (discount > next) setDiscount(Math.max(0, next));
          }}
          className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-base"
        />
      </label>
      <label className="block text-sm font-semibold">
        {phrase(
          locale,
          `Tour site discount % (0–${Math.max(0, deposit)})`,
          `ტურის საიტის ფასდაკლება % (0–${Math.max(0, deposit)})`,
          `Скидка сайта на тур % (0–${Math.max(0, deposit)})`,
        )}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={Math.max(0, deposit)}
          step={1}
          value={discount}
          onChange={(event) => setDiscount(Math.trunc(Number(event.target.value) || 0))}
          className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-base"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          {phrase(
            locale,
            "Taken from the tour online fee. The cash amount paid to the tour operator at the start stays the same.",
            "აკლდება ტურის ონლაინ საფასურს. ტუროპერატორისთვის ტურის დაწყებისას ხელზე გადასახდელი თანხა უცვლელი რჩება.",
            "Вычитается из онлайн-сбора тура. Сумма, которую клиент платит туроператору наличными в начале тура, не меняется.",
          )}
        </span>
      </label>
      <button
        type="submit"
        disabled={saving}
        className="inline-flex min-h-11 items-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-bold text-white disabled:opacity-60"
      >
        {saving ? "…" : phrase(locale, "Save tour percents", "ტურის პროცენტების შენახვა", "Сохранить проценты тура")}
      </button>
      {message ? <p className="text-sm font-semibold text-slate-700">{message}</p> : null}
    </form>
  );
}
