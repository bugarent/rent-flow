"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { TriangleAlert } from "lucide-react";

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      title: "ტურის შეთავაზების გამორთვა",
      question: "გსურთ გააუქმოთ და გამორთოთ ყველა ტურის შეთავაზება და ტურების კაბინეტი?",
      confirm: "დიახ, გამორთვა",
      cancel: "არა",
    };
  }
  if (locale === "ru") {
    return {
      title: "Отключение предложения туров",
      question: "Вы хотите отменить и отключить все предложения туров и кабинет туров?",
      confirm: "Да, отключить",
      cancel: "Нет",
    };
  }
  return {
    title: "Turn off tour offer",
    question: "Do you want to cancel and turn off all tour offers and the tours cabinet?",
    confirm: "Yes, turn off",
    cancel: "No",
  };
}

export function PartnerTourOfferOffDialog({
  locale,
  onConfirm,
  onCancel,
}: {
  locale: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = copyFor(locale);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div
      className="fixed inset-0 z-[230] flex items-end justify-center bg-black/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tour-offer-off-title"
        aria-describedby="tour-offer-off-question"
        className="mx-auto max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 text-slate-900 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600">
            <TriangleAlert className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 id="tour-offer-off-title" className="break-words text-base font-extrabold text-[#0b1f4b]">
              {t.title}
            </h2>
            <p id="tour-offer-off-question" className="mt-2 break-words text-sm leading-relaxed text-slate-700">
              {t.question}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-11 rounded-lg bg-[#dc2626] px-4 text-sm font-bold text-white hover:bg-[#b91c1c]"
          >
            {t.confirm}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
