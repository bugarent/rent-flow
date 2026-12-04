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
      clone: "ახალი ქვეყნის კაბინეტი",
      countries: "ქვეყნის კაბინეტები",
      pending: "მოდერაციაზეა",
      home: "ძირითადი კაბინეტი",
    };
  }
  if (locale === "ru") {
    return {
      clone: "Кабинет новой страны",
      countries: "Кабинеты стран",
      pending: "На модерации",
      home: "Основной кабинет",
    };
  }
  return {
    clone: "New country cabinet",
    countries: "Country cabinets",
    pending: "Pending moderation",
    home: "Main cabinet",
  };
}

/** Green-bar extras: clone CTA + approved country tabs (dropdown after 2). */
export function PersonalInfoCountryNav({
  prefill,
  className,
}: {
  prefill?: CountryCabinetPrefill;
  className?: string;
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
    "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded px-2 py-0.5 whitespace-nowrap opacity-65 hover:bg-black/5 hover:opacity-100";

  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-0.5", className)}>
        <button type="button" onClick={() => setFormOpen(true)} className={cn(tabClass, "font-bold text-[#0b5d2a]")}>
          {t.clone}
          {pending.length ? (
            <span className="rounded-full bg-amber-200 px-1.5 text-[10px] font-extrabold text-amber-950">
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
                className={tabClass}
                title={row.countryName}
              >
                <CountryFlag iso2={row.countryIso2} className="h-3 w-4" />
                <span>{row.countryName}</span>
              </button>
            ))
          : null}

        {mode === "dropdown" && approved.length ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={cn(tabClass, "font-bold")}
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

      <PartnerCountryCabinetForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmitted={reload}
        prefill={{ ...prefill, blockedCountries }}
      />
    </>
  );
}
