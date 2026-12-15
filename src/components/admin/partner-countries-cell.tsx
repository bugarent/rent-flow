"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { CLOSE_FLOATING_UI_EVENT, closeFloatingUi } from "@/lib/ui/floating-ui";
import { cn } from "@/lib/utils";

const INLINE_MAX = 2;
const FLOATING_ID_PREFIX = "admin-partner-countries-cell:";

type MenuPos = { top?: number; bottom?: number; left: number; width: number; maxHeight: number };

/**
 * Country column for admin partner rows: short list inline; when many countries,
 * a compact dropdown shows the full set without widening the table.
 * Menu portals to document.body so overflow-x-auto table wrappers cannot clip it.
 */
export function PartnerCountriesCell({
  country,
  countryIso2s = [],
  className,
}: {
  country?: string;
  countryIso2s?: string[];
  className?: string;
}) {
  const names = [
    ...new Set(
      (countryIso2s.length
        ? countryIso2s.map((iso) => worldCountryName(iso) || iso)
        : String(country || "")
            .split(",")
            .map((part) => part.trim())
      ).filter(Boolean),
    ),
  ];
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const place = () => {
      const btn = buttonRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const estimated = Math.min(192, names.length * 28 + 8);
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const openUp = spaceBelow < estimated && spaceAbove > spaceBelow;
      const maxHeight = Math.max(96, Math.min(192, openUp ? spaceAbove : spaceBelow));
      setPos({
        ...(openUp
          ? { bottom: window.innerHeight - rect.top + 4 }
          : { top: rect.bottom + 4 }),
        left: Math.min(Math.max(8, rect.left), window.innerWidth - 180),
        width: Math.max(rect.width, 160),
        maxHeight,
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, names.length]);

  const floatingId = `${FLOATING_ID_PREFIX}${menuId}`;

  useEffect(() => {
    const onCloseOthers = (event: Event) => {
      const exceptId = String((event as CustomEvent<{ exceptId?: string }>).detail?.exceptId || "");
      if (exceptId === floatingId) return;
      setOpen(false);
    };
    window.addEventListener(CLOSE_FLOATING_UI_EVENT, onCloseOthers);
    return () => window.removeEventListener(CLOSE_FLOATING_UI_EVENT, onCloseOthers);
  }, [floatingId]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!names.length) {
    return <span className={cn("text-slate-500", className)}>—</span>;
  }

  if (names.length <= INLINE_MAX) {
    return (
      <span className={cn("leading-tight text-slate-700", className)}>{names.join(", ")}</span>
    );
  }

  const preview = names.slice(0, INLINE_MAX).join(", ");
  const extra = names.length - INLINE_MAX;

  const menu =
    mounted && open && pos
      ? createPortal(
          <ul
            ref={menuRef}
            id={menuId}
            role="listbox"
            style={{
              position: "fixed",
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              width: pos.width,
              maxHeight: pos.maxHeight,
              zIndex: 80,
            }}
            className="overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-[11px] shadow-lg"
          >
            {names.map((name) => (
              <li key={name} className="px-2.5 py-1 font-semibold text-slate-800">
                {name}
              </li>
            ))}
          </ul>,
          document.body,
        )
      : null;

  return (
    <div className={cn("min-w-0", className)}>
      <button
        ref={buttonRef}
        type="button"
        className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight text-slate-800 hover:bg-slate-50"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen((value) => {
            const next = !value;
            if (next) closeFloatingUi(floatingId);
            return next;
          });
        }}
        title={names.join(", ")}
      >
        <span className="min-w-0 truncate">{preview}</span>
        <span className="shrink-0 text-slate-500">+{extra}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-slate-500", open && "rotate-180")} />
      </button>
      {menu}
    </div>
  );
}
