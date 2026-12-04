"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  PartnerCountryCabinetForm,
  type CountryCabinetPrefill,
} from "@/components/partner/partner-country-cabinet-form";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { countryCabinetNavMode } from "@/lib/partners/country-cabinet";
import { PARTNER_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

type CabinetRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  countryIso2: string;
  countryName: string;
  childPartnerId: string | null;
};

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      clone: "მომხმარებლის კლონირება",
      cloneShort: "კლონირება",
      countries: "ქვეყნის კაბინეტები",
      pending: "მოდერაციაზეა",
      home: "ძირითადი კაბინეტი",
      cardTitle: "მომხმარებლის კლონირება",
      cardBody:
        "თუ სხვა ქვეყანაშიც გაქვთ ავტოპარკი, გააგზავნეთ განაცხადი მოდერაციაზე. დამტკიცების შემდეგ იმ ქვეყნის კაბინეტი გამოჩნდება ამ ზოლში.",
      cardCta: "განაცხადის გახსნა",
    };
  }
  if (locale === "ru") {
    return {
      clone: "Клонирование кабинета",
      cloneShort: "Клон",
      countries: "Кабинеты стран",
      pending: "На модерации",
      home: "Основной кабинет",
      cardTitle: "Клонирование кабинета",
      cardBody:
        "Если у вас есть автопарк в другой стране, отправьте заявку на модерацию. После одобрения кабинет этой страны появится в этой полосе.",
      cardCta: "Открыть заявку",
    };
  }
  return {
    clone: "Clone cabinet",
    cloneShort: "Clone",
    countries: "Country cabinets",
    pending: "Pending moderation",
    home: "Main cabinet",
    cardTitle: "Clone cabinet",
    cardBody:
      "If you also run a fleet in another country, submit an application for moderation. After approval, that country’s cabinet appears on this bar.",
    cardCta: "Open application",
  };
}

/** Green-bar extras: clone CTA + approved country tabs (dropdown after 2). */
export function PersonalInfoCountryNav({
  prefill,
  className,
  variant = "bar",
}: {
  prefill?: CountryCabinetPrefill;
  className?: string;
  /** `bar` = sticky green-nav control; `card` = visible block inside main info. */
  variant?: "bar" | "card";
}) {
  const { locale } = usePartnerLocale();
  const t = useMemo(() => copyFor(locale), [locale]);
  const [rows, setRows] = useState<CabinetRow[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(() => {
    fetch("/api/partners/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        setRows(Array.isArray(data.applications) ? data.applications : []);
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const approved = rows.filter((row) => row.status === "APPROVED" && row.childPartnerId);
  const pending = rows.filter((row) => row.status === "PENDING");
  const mode = countryCabinetNavMode(approved.length);
  const blockedCountries = [
    ...approved.map((row) => row.countryIso2),
    ...pending.map((row) => row.countryIso2),
  ];

  const openCabinet = async (partnerId: string | null) => {
    setBusyId(partnerId || "root");
    try {
      const res = await fetch("/api/partners/country-cabinets/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId }),
      });
      if (!res.ok) return;
      window.location.href = PARTNER_BASE;
    } finally {
      setBusyId(null);
      setMenuOpen(false);
    }
  };

  const tabClass =
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 whitespace-nowrap";

  const form = (
    <PartnerCountryCabinetForm
      open={formOpen}
      onClose={() => setFormOpen(false)}
      onSubmitted={reload}
      prefill={{ ...prefill, blockedCountries }}
    />
  );

  if (variant === "card") {
    return (
      <>
        <div
          className={cn(
            "rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 py-3 sm:px-4",
            className,
          )}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#0b5d2a]">{t.cardTitle}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700 sm:text-sm">{t.cardBody}</p>
              {pending.length ? (
                <p className="mt-1 text-xs font-semibold text-amber-800">
                  {t.pending}: {pending.length}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-md bg-[#28a745] px-4 text-sm font-bold text-white hover:bg-[#23923d]"
            >
              {t.cardCta}
            </button>
          </div>
          {approved.length ? (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-emerald-200/80 pt-3">
              {approved.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  disabled={busyId === row.childPartnerId}
                  onClick={() => void openCabinet(row.childPartnerId)}
                  className="inline-flex min-h-10 items-center gap-2 rounded-md border border-emerald-300 bg-white px-3 text-xs font-bold text-slate-800"
                >
                  <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                  {row.countryName}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {form}
      </>
    );
  }

  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-1", className)}>
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className={cn(
            tabClass,
            "bg-[#28a745] font-extrabold text-white shadow-sm hover:bg-[#23923d]",
          )}
          title={t.clone}
        >
          <span className="hidden sm:inline">{t.clone}</span>
          <span className="sm:hidden">{t.cloneShort}</span>
          {pending.length ? (
            <span className="rounded-full bg-white/25 px-1.5 text-[10px] font-extrabold">
              {pending.length}
            </span>
          ) : null}
        </button>

        {mode === "tabs"
          ? approved.map((row) => (
              <button
                key={row.id}
                type="button"
                disabled={busyId === row.childPartnerId}
                onClick={() => void openCabinet(row.childPartnerId)}
                className={cn(tabClass, "bg-white/70 font-semibold text-[#143322] hover:bg-white")}
                title={row.countryName}
              >
                <CountryFlag iso2={row.countryIso2} className="h-3 w-4" />
                <span className="max-w-[7rem] truncate">{row.countryName}</span>
              </button>
            ))
          : null}

        {mode === "dropdown" && approved.length ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={cn(tabClass, "bg-white/70 font-bold text-[#143322] hover:bg-white")}
              aria-expanded={menuOpen}
            >
              {t.countries}
              <ChevronDown className={cn("h-3.5 w-3.5 transition", menuOpen && "rotate-180")} />
            </button>
            {menuOpen ? (
              <div className="absolute end-0 top-full z-50 mt-1 min-w-[12rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                <button
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => void openCabinet(null)}
                >
                  {t.home}
                </button>
                {approved.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    onClick={() => void openCabinet(row.childPartnerId)}
                  >
                    <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                    {row.countryName}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
      {form}
    </>
  );
}
