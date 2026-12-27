"use client";

import { useCallback, useEffect, useState } from "react";
import { Car, TreePalm } from "lucide-react";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { PARTNER_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

const BEFORE_TOUR_KEY = "rac-cabinet-before-tour";

function copyFor(locale: string) {
  if (locale === "ka") {
    return {
      tours: "ტურების კაბინეტი",
      cars: "მანქანების კაბინეტი",
      toursShort: "ტურები",
      carsShort: "მანქანები",
    };
  }
  if (locale === "ru") {
    return {
      tours: "Кабинет туров",
      cars: "Кабинет авто",
      toursShort: "Туры",
      carsShort: "Авто",
    };
  }
  return {
    tours: "Tours cabinet",
    cars: "Cars cabinet",
    toursShort: "Tours",
    carsShort: "Cars",
  };
}

/**
 * After admin approval, sits to the right of the country switcher and opens the tours cabinet.
 * On the tours cabinet it returns to the car cabinet that was open before the switch.
 */
export function PartnerTourCabinetSwitch({
  className,
  variant = "dark",
}: {
  className?: string;
  variant?: "dark" | "light";
}) {
  const { locale } = usePartnerLocale();
  const t = copyFor(locale);
  const [live, setLive] = useState(false);
  const [onTour, setOnTour] = useState(false);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [parentPartnerId, setParentPartnerId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);

  const reload = useCallback(() => {
    fetch("/api/partners/tour-cabinet", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return;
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
    reload();
  }, [reload]);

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
      window.location.assign(PARTNER_BASE);
    } catch {
      setSwitching(false);
    }
  };

  const dark = variant === "dark";
  const label = onTour ? t.cars : t.tours;
  const short = onTour ? t.carsShort : t.toursShort;

  return (
    <>
      {switching ? <RouteLoadingSpinner /> : null}
      <button
        type="button"
        onClick={() => void open()}
        title={label}
        className={cn(
          "inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-extrabold whitespace-nowrap shadow-sm",
          onTour
            ? dark
              ? "bg-white/15 text-white hover:bg-white/25"
              : "bg-[#0b1f4b] text-white hover:bg-[#123066]"
            : "text-white ring-1 ring-white/50 hover:brightness-110",
          className,
        )}
        style={
          onTour
            ? undefined
            : { backgroundImage: "linear-gradient(90deg, #0284c7 0%, #0d9488 52%, #f59e0b 100%)" }
        }
      >
        {onTour ? (
          <Car className="h-3.5 w-3.5 shrink-0" aria-hidden />
        ) : (
          <TreePalm className="h-4 w-4 shrink-0" color="#fef9c3" aria-hidden />
        )}
        <span className="hidden sm:inline">{label}</span>
        <span className="sm:hidden">{short}</span>
      </button>
    </>
  );
}
