"use client";

import { useEffect } from "react";
import { Car, MapPinned } from "lucide-react";
import { useSurfaceDictionary } from "@/components/providers/use-surface-dictionary";
import type { PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { cn } from "@/lib/utils";

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      title: "პარტნიორობის მიმართულება",
      close: "დახურვა",
      help: "აირჩიეთ, რომელი მიმართულებით გსურთ პარტნიორობა.",
      fleet: "ვფლობ ავტოპარკს",
      tour: "ტურები",
    };
  }
  if (locale === "ru") {
    return {
      title: "Направление партнёрства",
      close: "Закрыть",
      help: "Выберите направление, в котором хотите стать партнёром.",
      fleet: "У меня есть автопарк",
      tour: "Туры",
    };
  }
  return {
    title: "Partnership direction",
    close: "Close",
    help: "Choose the partnership direction you want to apply for.",
    fleet: "I own a fleet",
    tour: "Tours",
  };
}

const OPTIONS: Array<{
  sector: Extract<PartnerBusinessSector, "fleet" | "tour">;
  icon: typeof Car;
}> = [
  { sector: "fleet", icon: Car },
  { sector: "tour", icon: MapPinned },
];

export function PartnerDirectionModal({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (sector: PartnerBusinessSector) => void;
}) {
  const { locale } = useSurfaceDictionary();
  const t = copyFor(locale);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const labelFor = (sector: "fleet" | "tour") => (sector === "fleet" ? t.fleet : t.tour);

  return (
    <div
      className="fixed inset-0 z-[230] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="partner-direction-title"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-[#f4f7fb] text-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b bg-white px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2
              id="partner-direction-title"
              className="text-lg font-extrabold text-[#0b1f4b] sm:text-xl"
            >
              {t.title}
            </h2>
            <p className="mt-1 text-sm leading-snug text-slate-600">{t.help}</p>
          </div>
          <button
            type="button"
            className="min-h-10 shrink-0 px-2 text-sm font-semibold text-slate-500"
            onClick={onClose}
          >
            {t.close}
          </button>
        </div>

        <ul className="space-y-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
          {OPTIONS.map(({ sector, icon: Icon }) => (
            <li key={sector}>
              <button
                type="button"
                onClick={() => onSelect(sector)}
                className={cn(
                  "flex min-h-14 w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition",
                  "hover:border-emerald-400 hover:bg-emerald-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500",
                )}
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0b1f4b]/10 text-[#0b1f4b]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0 flex-1 text-base font-bold text-[#0b1f4b]">
                  {labelFor(sector)}
                </span>
                <span className="shrink-0 text-lg text-slate-400" aria-hidden>
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
