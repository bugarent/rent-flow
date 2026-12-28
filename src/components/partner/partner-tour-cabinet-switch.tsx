"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Car, TreePalm } from "lucide-react";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import type { CabinetSwitchSeed } from "@/lib/partners/cabinet-switch-seed";
import { PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE } from "@/lib/i18n/partner-config";
import { persistPref } from "@/lib/i18n/pref-storage";
import { PARTNER_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

const BEFORE_TOUR_KEY = "rac-cabinet-before-tour";

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      tours: "ტურების კაბინეტი",
      cars: "მანქანების კაბინეტი",
    };
  }
  if (locale === "ru") {
    return {
      tours: "Кабинет туров",
      cars: "Кабинет авто",
    };
  }
  return {
    tours: "Tours cabinet",
    cars: "Cars cabinet",
  };
}

/**
 * After admin approval, sits to the right of the country switcher and opens the tours cabinet.
 * On the tours cabinet it returns to the car cabinet that was open before the switch.
 */
export function PartnerTourCabinetSwitch({
  className,
  initial = null,
  initialFresh = false,
}: {
  className?: string;
  variant?: "dark" | "light";
  initial?: CabinetSwitchSeed | null;
  initialFresh?: boolean;
}) {
  const { locale } = usePartnerLocale();
  const t = copyFor(locale);
  const [live, setLive] = useState(Boolean(initial?.tourLive));
  const [onTour, setOnTour] = useState(Boolean(initial?.onTourCabinet));
  const [activePartnerId, setActivePartnerId] = useState<string | null>(initial?.activePartnerId ?? null);
  const [parentPartnerId, setParentPartnerId] = useState<string | null>(initial?.parentPartnerId ?? null);
  const [switching, setSwitching] = useState(false);

  const fetchedRef = useRef(false);

  useEffect(() => {
    if (!initial || fetchedRef.current) return;
    setLive(initial.tourLive);
    setOnTour(initial.onTourCabinet);
    setActivePartnerId(initial.activePartnerId);
    setParentPartnerId(initial.parentPartnerId);
  }, [initial]);

  const reload = useCallback(() => {
    fetch("/api/partners/tour-cabinet", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
        fetchedRef.current = true;
        setLive(Boolean(data.live));
        setOnTour(Boolean(data.onTourCabinet));
        setActivePartnerId(typeof data.activePartnerId === "string" ? data.activePartnerId : null);
        setParentPartnerId(typeof data.parentPartnerId === "string" ? data.parentPartnerId : null);
      })
      .catch(() => {
        /* keep last */
      });
  }, []);

  useEffect(() => {
    if (!initialFresh) reload();
  }, [reload, initialFresh]);

  if (!live) return null;

  const open = async () => {
    if (switching) return;
    setSwitching(true);
    try {
      if (!onTour) {
        try {
          const fleetId =
            activePartnerId && parentPartnerId && activePartnerId !== parentPartnerId
              ? activePartnerId
              : "";
          sessionStorage.setItem(BEFORE_TOUR_KEY, fleetId);
        } catch {
          /* private mode */
        }
        const res = await fetch("/api/partners/tour-cabinet/active", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: "tour" }),
          cache: "no-store",
        });
        if (!res.ok) {
          setSwitching(false);
          reload();
          return;
        }
      } else {
        let previous = "";
        try {
          previous = sessionStorage.getItem(BEFORE_TOUR_KEY) || "";
        } catch {
          previous = "";
        }
        const res = await fetch("/api/partners/tour-cabinet/active", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target: "fleet", partnerId: previous || null }),
          cache: "no-store",
        });
        if (!res.ok) {
          setSwitching(false);
          reload();
          return;
        }
      }
      persistPref(PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE, onTour ? "fleet" : "tour");
      window.location.assign(PARTNER_BASE);
    } catch {
      setSwitching(false);
    }
  };

  const label = onTour ? t.cars : t.tours;

  return (
    <>
      {switching ? <RouteLoadingSpinner /> : null}
      <button
        type="button"
        onClick={() => void open()}
        title={label}
        className={cn(
          "inline-flex min-h-10 shrink-0 items-center justify-center gap-1 rounded-full px-2 py-1 text-xs font-extrabold leading-tight shadow-sm md:min-h-8 md:whitespace-nowrap md:text-[11px]",
          onTour
            ? "text-white ring-1 ring-white/50 hover:brightness-110"
            : "text-white ring-1 ring-white/50 hover:brightness-110",
          className,
        )}
        style={
          onTour
            ? { backgroundImage: "linear-gradient(90deg, #2563eb 0%, #7c3aed 55%, #db2777 100%)" }
            : { backgroundImage: "linear-gradient(90deg, #0284c7 0%, #0d9488 52%, #f59e0b 100%)" }
        }
      >
        {onTour ? (
          <Car className="h-4 w-4 shrink-0" color="#fef9c3" aria-hidden />
        ) : (
          <TreePalm className="h-4 w-4 shrink-0" color="#fef9c3" aria-hidden />
        )}
        <span className="min-w-0 md:truncate">{label}</span>
      </button>
    </>
  );
}
