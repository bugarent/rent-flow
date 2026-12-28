"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, MoreVertical, Trash2 } from "lucide-react";
import { CountryFlag } from "@/components/ui/country-flag";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { fetchPartnerChromeSettings } from "@/components/partner/partner-chrome-settings";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import type { CabinetSwitchSeed } from "@/lib/partners/cabinet-switch-seed";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { tourCountryName, tourUi } from "@/lib/tours/tour-ui";
import { PARTNER_BASE } from "@/lib/routes";
import { CLOSE_FLOATING_UI_EVENT, closeFloatingUi } from "@/lib/ui/floating-ui";
import { cn } from "@/lib/utils";

const FLOATING_ID = "partner-country-cabinet-switch";
const SWITCH_GRADIENT = "linear-gradient(90deg, #4f46e5 0%, #7c3aed 55%, #db2777 100%)";

type CabinetRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  countryIso2: string;
  countryName: string;
  childPartnerId: string | null;
};

type MenuPos = { top: number; left: number; width: number; maxHeight: number };

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      cabinets: "სხვა ქვეყნის ავტოპარკი",
      home: "ძირითადი კაბინეტი",
      remove: "წაშლა",
      removeConfirm: "წავშალოთ ეს ქვეყნის კაბინეტი? მთავარი კაბინეტი არ წაიშლება.",
      more: "მეტი",
    };
  }
  if (locale === "ru") {
    return {
      cabinets: "Автопарк другой страны",
      home: "Основной кабинет",
      remove: "Удалить",
      removeConfirm: "Удалить этот кабинет страны? Основной кабинет не удаляется.",
      more: "Ещё",
    };
  }
  return {
    cabinets: "Other country fleet",
    home: "Main cabinet",
    remove: "Delete",
    removeConfirm: "Delete this country cabinet? The main cabinet will not be removed.",
    more: "More",
  };
}

/**
 * Top-bar country switcher: main (registration) country first, then every approved
 * country cabinet. Menu portals to body so calendar overflow / nav scroll cannot clip it.
 */
export function PartnerCountryCabinetSwitch({
  className,
  tourCabinet = false,
  initial = null,
  initialFresh = false,
}: {
  className?: string;
  variant?: "dark" | "light";
  tourCabinet?: boolean;
  initial?: CabinetSwitchSeed | null;
  initialFresh?: boolean;
}) {
  const { locale, dictionary } = usePartnerLocale();
  const t = useMemo(() => {
    if (!tourCabinet) return copyFor(locale);
    return {
      cabinets: tourUi(locale, "Other country fleet", "სხვა ქვეყნის ავტოპარკი", "Автопарк другой страны"),
      home: tourUi(locale, "Main cabinet", "ძირითადი კაბინეტი", "Основной кабинет"),
      remove: tourUi(locale, "Delete", "წაშლა", "Удалить"),
      removeConfirm: tourUi(
        locale,
        "Delete this country cabinet? The main cabinet will not be removed.",
        "წავშალოთ ეს ქვეყნის კაბინეტი? მთავარი კაბინეტი არ წაიშლება.",
        "Удалить этот кабинет страны? Основной кабинет не удаляется.",
      ),
      more: tourUi(locale, "More", "მეტი", "Ещё"),
    };
  }, [locale, tourCabinet]);
  const [rows, setRows] = useState<CabinetRow[]>(initial?.countries ?? []);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(initial?.activePartnerId ?? null);
  const [parentPartnerId, setParentPartnerId] = useState<string | null>(initial?.parentPartnerId ?? null);
  const [homeIso, setHomeIso] = useState(initial?.homeCountryIso2 ?? "");
  const [menuOpen, setMenuOpen] = useState(false);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  /** Full-page RAC spinner from the click until the new cabinet document loads. */
  const [switching, setSwitching] = useState(false);
  const [loaded, setLoaded] = useState(Boolean(initial));
  /** Stays hidden until the active cabinet is confirmed as a car cabinet. */
  const [fleetConfirmed, setFleetConfirmed] = useState(Boolean(initial));
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const switchLockRef = useRef(false);
  const fetchedRef = useRef(false);
  const confirmedRef = useRef(false);

  useEffect(() => {
    if (!initial || fetchedRef.current || switchLockRef.current) return;
    setRows(initial.countries);
    setActivePartnerId(initial.activePartnerId);
    setParentPartnerId(initial.parentPartnerId);
    setHomeIso(initial.homeCountryIso2);
    setLoaded(true);
    if (!confirmedRef.current) setFleetConfirmed(true);
  }, [initial]);

  const reload = useCallback(() => {
    fetch("/api/partners/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || switchLockRef.current) return;
        fetchedRef.current = true;
        setRows(Array.isArray(data.applications) ? data.applications : []);
        setParentPartnerId(typeof data.parentPartnerId === "string" ? data.parentPartnerId : null);
        setActivePartnerId(typeof data.activePartnerId === "string" ? data.activePartnerId : null);
        setHomeIso(
          typeof data.homeCountryIso2 === "string" ? data.homeCountryIso2.trim().toUpperCase() : "",
        );
      })
      .catch(() => {
        /* keep last */
      })
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!initialFresh) reload();
  }, [reload, initialFresh]);

  useEffect(() => {
    let cancelled = false;
    void fetchPartnerChromeSettings().then((data) => {
      if (cancelled) return;
      confirmedRef.current = true;
      setFleetConfirmed(primaryBusinessSector(data.businessSectors) !== "tour");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useLayoutEffect(() => {
    if (!menuOpen) {
      setPos(null);
      return;
    }
    const place = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const width = Math.max(rect.width, 240);
      const maxHeight = Math.min(window.innerHeight * 0.7, 352);
      let left = rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const top = Math.min(rect.bottom + 4, window.innerHeight - 120);
      setPos({ top, left, width, maxHeight });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [menuOpen]);

  useEffect(() => {
    const onCloseOthers = (event: Event) => {
      const exceptId = String((event as CustomEvent<{ exceptId?: string }>).detail?.exceptId || "");
      if (exceptId === FLOATING_ID) return;
      setMenuOpen(false);
      setRowMenuId(null);
    };
    window.addEventListener(CLOSE_FLOATING_UI_EVENT, onCloseOthers);
    return () => window.removeEventListener(CLOSE_FLOATING_UI_EVENT, onCloseOthers);
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      setRowMenuId(null);
      return;
    }
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setMenuOpen(false);
      setRowMenuId(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setRowMenuId(null);
      }
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const approved = rows.filter((row) => row.status === "APPROVED" && row.childPartnerId);
  if (tourCabinet || !fleetConfirmed) return null;
  if (!loaded || !approved.length) return null;

  const homeName = homeIso
    ? tourCabinet
      ? tourCountryName(locale, homeIso)
      : worldCountryName(homeIso)
    : t.home;
  const onHome =
    !activePartnerId ||
    !parentPartnerId ||
    activePartnerId === parentPartnerId ||
    !approved.some((row) => row.childPartnerId === activePartnerId);
  const activeClone = approved.find((row) => row.childPartnerId === activePartnerId);
  const triggerIso = onHome ? homeIso : activeClone?.countryIso2 || homeIso;
  const triggerLabel = onHome
    ? homeName
    : tourCabinet && activeClone
      ? tourCountryName(locale, activeClone.countryIso2, activeClone.countryName)
      : activeClone?.countryName || homeName;

  const openCabinet = async (partnerId: string | null) => {
    if (switchLockRef.current || busyId || switching) return;

    const goingHome = !partnerId;
    const alreadyOnTarget = goingHome
      ? onHome
      : Boolean(partnerId && partnerId === activePartnerId);
    if (alreadyOnTarget) {
      setMenuOpen(false);
      setRowMenuId(null);
      return;
    }

    const key = partnerId || "root";
    switchLockRef.current = true;
    closeFloatingUi();
    // Fix selection + show spinner on the same click, before the network round-trip.
    setBusyId(key);
    setSwitching(true);
    setActivePartnerId(goingHome ? parentPartnerId : partnerId);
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
        switchLockRef.current = false;
        setBusyId(null);
        setSwitching(false);
        reload();
        return;
      }
      // Hard open so every portal surface reloads against the new cookie.
      window.location.assign(PARTNER_BASE);
    } catch {
      switchLockRef.current = false;
      setBusyId(null);
      setSwitching(false);
      reload();
    }
  };

  const removeCabinet = async (row: CabinetRow) => {
    if (switchLockRef.current || switching) return;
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
        switchLockRef.current = true;
        setSwitching(true);
        setActivePartnerId(parentPartnerId);
        window.location.assign(PARTNER_BASE);
        return;
      }
    } finally {
      if (!switchLockRef.current) setBusyId(null);
    }
  };

  const menu =
    mounted && menuOpen && pos
      ? createPortal(
          <div
            ref={menuRef}
            role="listbox"
            data-cabinet-switch-menu
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              zIndex: 80,
            }}
            className="overflow-y-auto rounded-lg border border-violet-200 bg-white pb-1 text-slate-900 shadow-lg"
          >
            <div
              aria-hidden
              className="sticky top-0 z-10 mb-1 h-1.5"
              style={{ backgroundImage: SWITCH_GRADIENT }}
            />
            <button
              type="button"
              role="option"
              aria-selected={onHome}
              disabled={busyId === "root"}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold",
                onHome ? "bg-violet-50 text-violet-900 hover:bg-violet-100" : "text-slate-800 hover:bg-violet-50",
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
                    selected ? "bg-violet-50" : "hover:bg-violet-50",
                  )}
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    disabled={busyId === row.childPartnerId || busyId === row.id}
                    className={cn(
                      "flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left text-xs font-semibold",
                      selected ? "text-violet-900" : "text-slate-800",
                    )}
                    onClick={() => void openCabinet(row.childPartnerId)}
                  >
                    <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                    <span className="truncate">
                      {tourCabinet ? tourCountryName(locale, row.countryIso2, row.countryName) : row.countryName}
                    </span>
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
          </div>,
          document.body,
        )
      : null;

  const switchOverlay =
    mounted && switching
      ? createPortal(<RouteLoadingSpinner label={triggerLabel || t.cabinets} />, document.body)
      : null;

  return (
    <div className={cn("relative", className)} data-cabinet-switch>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (switching) return;
          setMenuOpen((open) => {
            const next = !open;
            if (next) closeFloatingUi(FLOATING_ID);
            return next;
          });
        }}
        disabled={switching}
        className={cn(
          "inline-flex h-8 w-full min-w-0 items-center justify-center gap-1 rounded-lg px-2 text-xs font-extrabold leading-none whitespace-nowrap text-white shadow-sm ring-1 ring-white/50 hover:brightness-110 md:w-auto md:max-w-[15rem] md:justify-start md:rounded-full md:text-[11px]",
          switching && "opacity-70",
        )}
        style={{ backgroundImage: SWITCH_GRADIENT }}
        aria-expanded={menuOpen}
        aria-haspopup="listbox"
        aria-busy={switching}
        title={t.cabinets}
        aria-label={t.cabinets}
      >
        {triggerIso ? <CountryFlag iso2={triggerIso} className="h-3.5 w-5 shrink-0" /> : null}
        <span className="min-w-0 truncate leading-normal md:hidden">{dictionary.cabinetSwitch.countries}</span>
        <span className="hidden min-w-0 truncate leading-normal md:inline">{t.cabinets}</span>
        <ChevronDown className={cn("h-3 w-3 shrink-0 opacity-70 transition", menuOpen && "rotate-180")} />
      </button>
      {menu}
      {switchOverlay}
    </div>
  );
}
