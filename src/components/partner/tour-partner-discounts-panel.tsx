"use client";

import { useEffect, useState } from "react";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { tourUi } from "@/lib/tours/tour-ui";
import { tourApiError } from "@/lib/tours/tour-api-errors";

export function TourPartnerDiscountsPanel() {
  const { locale } = usePartnerLocale();
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  const [percent, setPercent] = useState(0);
  const [siteDiscount, setSiteDiscount] = useState(0);
  const [deposit, setDeposit] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/partner/tour-discounts", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { percent?: number; siteDiscountPercent?: number; depositPercent?: number }) => {
        if (cancelled) return;
        if (typeof data.percent === "number") setPercent(data.percent);
        if (typeof data.siteDiscountPercent === "number") setSiteDiscount(data.siteDiscountPercent);
        if (typeof data.depositPercent === "number") setDeposit(data.depositPercent);
      })
      .catch(() => {
        if (!cancelled) setMessage(tx("Could not load the tour discount.", "ტურის ფასდაკლება ვერ ჩაიტვირთა.", "Не удалось загрузить скидку тура."));
      });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/partner/tour-discounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ percent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; percent?: number };
      if (!res.ok) throw new Error(data.error || tx("Save failed", "შენახვა ვერ მოხერხდა", "Не удалось сохранить"));
      if (typeof data.percent === "number") setPercent(data.percent);
      setMessage(tx("Tour discount saved.", "ტურის ფასდაკლება შენახულია.", "Скидка тура сохранена."));
    } catch (err) {
      setMessage(tourApiError(locale, err instanceof Error ? err.message : "", tx("Save failed", "შენახვა ვერ მოხერხდა", "Не удалось сохранить")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-xl px-4 py-6">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">{tx("Tour discounts", "ტურების ფასდაკლებები", "Скидки на туры")}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">
        {tx(
          "This percent reduces your tour ticket prices. The start/transfer fee stays unchanged. The site online percent and site discount are set by the admin.",
          "ეს პროცენტი ამცირებს თქვენი ტურის ბილეთის ფასს. დაწყების/ტრანსფერის საფასური უცვლელი რჩება. ონლაინ პროცენტს და საიტის ფასდაკლებას ადმინი აყენებს.",
          "Этот процент снижает цену билетов вашего тура. Сбор за старт/трансфер не меняется. Онлайн-процент и скидку сайта задаёт администратор.",
        )}
      </p>
      <label className="mt-4 block text-sm font-semibold text-[#0b1f4b]">
        {tx("Tour ticket discount % (0–90)", "ტურის ბილეთის ფასდაკლება % (0–90)", "Скидка на билет тура % (0–90)")}
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={90}
          step={1}
          value={percent}
          onChange={(event) => setPercent(Math.trunc(Number(event.target.value) || 0))}
          className="mt-1 w-full min-h-11 rounded-lg border border-slate-300 px-3 text-base"
        />
      </label>
      <p className="mt-3 text-sm text-slate-600">
        {tx("Online payment", "ონლაინ გადახდა", "Онлайн-оплата")}: {deposit}% · {tx("Site discount", "საიტის ფასდაკლება", "Скидка сайта")}: {siteDiscount}%
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-bold text-white disabled:opacity-60"
      >
        {busy ? "…" : tx("Save", "შენახვა", "Сохранить")}
      </button>
      {message ? <p className="mt-3 text-sm font-semibold text-slate-700">{message}</p> : null}
    </section>
  );
}
