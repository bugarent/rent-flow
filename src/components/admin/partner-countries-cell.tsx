"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { cn } from "@/lib/utils";

const INLINE_MAX = 2;

/**
 * Country column for admin partner rows: short list inline; when many countries,
 * a compact dropdown shows the full set without widening the table.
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
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)}>
      <button
        type="button"
        className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-left text-[11px] font-semibold leading-tight text-slate-800 hover:bg-slate-50"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        title={names.join(", ")}
      >
        <span className="min-w-0 truncate">{preview}</span>
        <span className="shrink-0 text-slate-500">+{extra}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-slate-500", open && "rotate-180")} />
      </button>
      {open ? (
        <ul
          id={menuId}
          role="listbox"
          className="absolute left-0 z-30 mt-1 max-h-48 min-w-[10rem] overflow-y-auto rounded-md border border-slate-200 bg-white py-1 text-[11px] shadow-lg"
        >
          {names.map((name) => (
            <li key={name} className="px-2.5 py-1 font-semibold text-slate-800">
              {name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
