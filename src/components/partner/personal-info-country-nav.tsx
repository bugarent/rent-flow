"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, MoreVertical, Trash2 } from "lucide-react";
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
      remove: "წაშლა",
      removeConfirm: "წავშალოთ ეს ქვეყნის კაბინეტი? მთავარი კაბინეტი არ წაიშლება.",
      more: "მეტი",
    };
  }
  if (locale === "ru") {
    return {
      clone: "Клонирование кабинета",
      cloneShort: "Клон",
      cabinets: "Кабинеты",
      home: "Основной кабинет",
      remove: "Удалить",
      removeConfirm: "Удалить этот кабинет страны? Основной кабинет не удаляется.",
      more: "Ещё",
    };
  }
  return {
    clone: "Clone cabinet",
    cloneShort: "Clone",
    cabinets: "Cabinets",
    home: "Main cabinet",
    remove: "Delete",
    removeConfirm: "Delete this country cabinet? The main cabinet will not be removed.",
    more: "More",
  };
}

/** Green-bar: clone CTA + country-cabinet dropdown (home + approved clones). */
export function PersonalInfoCountryNav({
  prefill,
  homeCountryIso2,
  className,
}: {
  prefill?: CountryCabinetPrefill;
  /** Fallback only — API `homeCountryIso2` (root partner) wins when present. */
  homeCountryIso2?: string;
  className?: string;
}) {
  const { locale } = usePartnerLocale();
  const t = useMemo(() => copyFor(locale), [locale]);
  const [rows, setRows] = useState<CabinetRow[]>([]);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [parentPartnerId, setParentPartnerId] = useState<string | null>(null);
  const [apiHomeIso, setApiHomeIso] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reload = useCallback(() => {
    fetch("/api/partners/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        setRows(Array.isArray(data.applications) ? data.applications : []);
        setParentPartnerId(typeof data.parentPartnerId === "string" ? data.parentPartnerId : null);
        setActivePartnerId(typeof data.activePartnerId === "string" ? data.activePartnerId : null);
        setApiHomeIso(
          typeof data.homeCountryIso2 === "string" ? data.homeCountryIso2.trim().toUpperCase() : "",
        );
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    if (!menuOpen) {
      setRowMenuId(null);
      return;
    }
    const onDoc = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-cabinet-menu]")) return;
      setMenuOpen(false);
      setRowMenuId(null);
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

  const homeIso = (apiHomeIso || homeCountryIso2 || "").trim().toUpperCase();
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
    if (busyId) return;
    const key = partnerId || "root";
    // Close menu immediately so the first click feels instant.
    setBusyId(key);
    setMenuOpen(false);
    setRowMenuId(null);
    try {
      const res = await fetch("/api/partners/country-cabinets/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ partnerId }),
        cache: "no-store",
      });
      if (!res.ok) {
        setBusyId(null);
        return;
      }
      // Always open the calendar for the selected cabinet (full load picks up the cookie).
      window.location.assign(PARTNER_BASE);
    } catch {
      setBusyId(null);
    }
  };

  const removeCabinet = async (row: CabinetRow) => {
    if (!window.confirm(t.removeConfirm)) return;
    setBusyId(row.id);
    setRowMenuId(null);
    try {
      const res = await fetch("/api/partners/country-cabinets", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: row.id }),
      });
      if (!res.ok) return;
      const wasActive = row.childPartnerId && row.childPartnerId === activePartnerId;
      await reload();
      if (wasActive) {
        window.location.assign(PARTNER_BASE);
        return;
      }
    } finally {
      setBusyId(null);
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
                className="absolute end-0 top-full z-50 mt-1 min-w-[15rem] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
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
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{homeName}</span>
                    <span className="block text-[10px] font-medium text-slate-500">{t.home}</span>
                  </span>
                </button>
                {approved.map((row) => {
                  const selected = row.childPartnerId === activePartnerId;
                  const rowMenuOpen = rowMenuId === row.id;
                  return (
                    <div
                      key={row.id}
                      className={cn(
                        "group relative flex items-stretch",
                        selected ? "bg-emerald-50" : "hover:bg-slate-50",
                      )}
                    >
                      <button
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={busyId === row.childPartnerId || busyId === row.id}
                        className={cn(
                          "flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold",
                          selected ? "text-emerald-900" : "text-slate-800",
                        )}
                        onClick={() => void openCabinet(row.childPartnerId)}
                      >
                        <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                        <span className="truncate">{row.countryName}</span>
                      </button>
                      <div className="relative flex items-center pe-1">
                        <button
                          type="button"
                          className={cn(
                            "inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition",
                            "opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100",
                            rowMenuOpen && "opacity-100 bg-slate-100 text-slate-800",
                            "hover:bg-slate-100 hover:text-slate-900",
                          )}
                          aria-label={t.more}
                          aria-expanded={rowMenuOpen}
                          disabled={busyId === row.id}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setRowMenuId((id) => (id === row.id ? null : row.id));
                          }}
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {rowMenuOpen ? (
                          <div className="absolute end-0 top-full z-[60] mt-0.5 min-w-[8.5rem] rounded-md border border-slate-200 bg-white py-1 shadow-md">
                            <button
                              type="button"
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold text-red-700 hover:bg-red-50"
                              disabled={busyId === row.id}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void removeCabinet(row);
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              {t.remove}
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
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
