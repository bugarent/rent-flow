"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Car, TreePalm } from "lucide-react";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import type { CabinetSwitchSeed } from "@/lib/partners/cabinet-switch-seed";
import { PARTNER_SECTOR_COOKIE, PARTNER_SECTOR_STORAGE } from "@/lib/i18n/partner-config";
import { persistPref } from "@/lib/i18n/pref-storage";
import { PARTNER_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

const BEFORE_TOUR_KEY = "rac-cabinet-before-tour";

/**
 * Segmented Fleet | Tours switch shown once the tours cabinet is live.
 * Going back to Fleet returns to the car cabinet that was open before the switch.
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
  const t = usePartnerLocale().dictionary.cabinetSwitch;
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

  const tabs = [
    {
      id: "fleet",
      label: t.fleet,
      Icon: Car,
      isActive: !onTour,
      fill: "linear-gradient(90deg, #1d4ed8 0%, #2563eb 100%)",
    },
    {
      id: "tours",
      label: t.tours,
      Icon: TreePalm,
      isActive: onTour,
      fill: "linear-gradient(90deg, #0f766e 0%, #059669 100%)",
    },
  ];

  return (
    <>
      <div
        role="tablist"
        aria-label={t.label}
        aria-busy={switching}
        data-cabinet-tabs
        className={cn(
          "inline-flex h-8 min-w-0 items-center gap-0.5 rounded-lg border-2 p-0.5 shadow-md",
          className,
        )}
        style={{
          backgroundImage: "linear-gradient(90deg, #bfdbfe 0%, #e2e8f0 50%, #a7f3d0 100%)",
          borderColor: onTour ? "#34d399" : "#38bdf8",
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
          const forward = (event.key === "ArrowRight") !== rtl;
          items[(index + (forward ? 1 : items.length - 1)) % items.length]?.focus();
        }}
      >
        {tabs.map(({ id, label, Icon, isActive, fill }, index) => (
          <Fragment key={id}>
            {index > 0 ? (
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" color="#000000" strokeWidth={2.75} aria-hidden />
            ) : null}
            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              tabIndex={isActive ? 0 : -1}
              title={label}
              onClick={() => {
                if (!isActive) void open();
              }}
              className={cn(
                "inline-flex h-full min-w-0 flex-auto items-center justify-center gap-1 rounded-md px-2 text-xs leading-none whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0b1f4b] md:px-1.5 md:text-[11px]",
                isActive
                  ? "cursor-default font-extrabold text-white shadow-md"
                  : "font-semibold hover:brightness-95",
              )}
              style={
                isActive
                  ? { backgroundImage: fill }
                  : { backgroundColor: "#cbd5e1", color: "#334155", boxShadow: "inset 0 0 0 1.5px #000000" }
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 truncate leading-normal whitespace-nowrap">{label}</span>
            </button>
          </Fragment>
        ))}
      </div>
      {switching ? <RouteLoadingSpinner /> : null}
    </>
  );
}
