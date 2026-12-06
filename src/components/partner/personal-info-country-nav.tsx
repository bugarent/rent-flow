"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  PartnerCountryCabinetForm,
  type CountryCabinetPrefill,
} from "@/components/partner/partner-country-cabinet-form";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { worldCountryName } from "@/lib/catalog/world-countries";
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
      cabinets: "კაბინეტები",
      home: "ძირითადი კაბინეტი",
    };
  }
  if (locale === "ru") {
    return {
      clone: "Клонирование кабинета",
      cloneShort: "Клон",
      cabinets: "Кабинеты",
      home: "Основной кабинет",
    };
  }
  return {
    clone: "Clone cabinet",
    cloneShort: "Clone",
    cabinets: "Cabinets",
    home: "Main cabinet",
  };
}

/** Green-bar: clone CTA + country-cabinet dropdown (home + approved clones). */
export function PersonalInfoCountryNav({
  prefill,
  homeCountryIso2,
  className,
}: {
  prefill?: CountryCabinetPrefill;
  /** Primary cabinet country (ISO2) shown first in the switcher. */
  homeCountryIso2?: string;
  className?: string;
}) {
  const { locale } = usePartnerLocale();
  const router = useRouter();
  const t = useMemo(() => copyFor(locale), [locale]);
  const [rows, setRows] = useState<CabinetRow[]>([]);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [parentPartnerId, setParentPartnerId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(() => {
    fetch("/api/partners/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        setRows(Array.isArray(data.applications) ? data.applications : []);
        setParentPartnerId(typeof data.parentPartnerId === "string" ? data.parentPartnerId : null);
        setActivePartnerId(typeof data.activePartnerId === "string" ? data.activePartnerId : null);
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-cabinet-menu]")) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  const approved = rows.filter((row) => row.status === "APPROVED" && row.childPartnerId);
  const pending = rows.filter((row) => row.status === "PENDING");
  const blockedCountries = [
    ...approved.map((row) => row.countryIso2),
    ...pending.map((row) => row.countryIso2),
  ];

  const homeIso = (homeCountryIso2 || "").trim().toUpperCase();
  const homeName = homeIso ? worldCountryName(homeIso) : t.home;
  const onHome =
    !activePartnerId ||
    !parentPartnerId ||
    activePartnerId === parentPartnerId ||
    !approved.some((row) => row.childPartnerId === activePartnerId);
  const activeClone = approved.find((row) => row.childPartnerId === activePartnerId);
  const triggerIso = onHome ? homeIso : activeClone?.countryIso2 || homeIso;
  const triggerLabel = onHome ? homeName : activeClone?.countryName || homeName;

  const openCabinet = async (partnerId: string | null) => {
    setBusyId(partnerId || "root");
    try {
      const res = await fetch("/api/partners/country-cabinets/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId }),
      });
      if (!res.ok) return;
      // Land on personal-info: clone keeps personal fields; fleet/pricing filled per country.
      router.push(`${PARTNER_BASE}/personal-info`);
      router.refresh();
    } finally {
      setBusyId(null);
      setMenuOpen(false);
    }
  };

  const tabClass =
    "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 whitespace-nowrap";

  return (
    <>
      <div className={cn("flex shrink-0 items-center gap-1", className)}>
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className={cn(
            tabClass,
            "font-extrabold shadow-sm",
            pending.length
              ? "bg-[#eab308] text-[#713f12] hover:bg-[#ca8a04]"
              : "bg-[#28a745] text-white hover:bg-[#23923d]",
          )}
          title={t.clone}
          aria-busy={pending.length > 0}
        >
          <span className="hidden sm:inline">{t.clone}</span>
          <span className="sm:hidden">{t.cloneShort}</span>
          {pending.length ? (
            <span
              className={cn(
                "rounded-full px-1.5 text-[10px] font-extrabold",
                "bg-[#713f12]/15 text-[#713f12]",
              )}
            >
              {pending.length}
            </span>
          ) : null}
        </button>

        {approved.length ? (
          <div className="relative" data-cabinet-menu>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className={cn(tabClass, "bg-white/80 font-bold text-[#143322] hover:bg-white")}
              aria-expanded={menuOpen}
              aria-haspopup="listbox"
              title={t.cabinets}
            >
              {triggerIso ? <CountryFlag iso2={triggerIso} className="h-3.5 w-5" /> : null}
              <span className="max-w-[8rem] truncate">{triggerLabel}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition", menuOpen && "rotate-180")} />
            </button>
            {menuOpen ? (
              <div
                role="listbox"
                className="absolute end-0 top-full z-50 mt-1 min-w-[14rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={onHome}
                  disabled={busyId === "root"}
                  className={cn(
                    "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold hover:bg-slate-50",
                    onHome ? "bg-emerald-50 text-emerald-900" : "text-slate-800",
                  )}
                  onClick={() => void openCabinet(null)}
                >
                  {homeIso ? <CountryFlag iso2={homeIso} className="h-3.5 w-5" /> : null}
                  <span className="min-w-0">
                    <span className="block truncate">{homeName}</span>
                    <span className="block text-[10px] font-medium text-slate-500">{t.home}</span>
                  </span>
                </button>
                {approved.map((row) => {
                  const selected = row.childPartnerId === activePartnerId;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      disabled={busyId === row.childPartnerId}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold hover:bg-slate-50",
                        selected ? "bg-emerald-50 text-emerald-900" : "text-slate-800",
                      )}
                      onClick={() => void openCabinet(row.childPartnerId)}
                    >
                      <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                      <span className="truncate">{row.countryName}</span>
                    </button>
                  );
                })}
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
