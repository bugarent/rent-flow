"use client";

import { cn } from "@/lib/utils";

export type HeroSearchMode = "cars" | "tours";

/** Cars / Tours switch above the homepage search bar. */
export function HeroModeTabs({
  mode,
  onChange,
  carsLabel,
  toursLabel,
  onToursIntent,
}: {
  mode: HeroSearchMode;
  onChange: (mode: HeroSearchMode) => void;
  carsLabel: string;
  toursLabel: string;
  onToursIntent?: () => void;
}) {
  const base =
    "box-border inline-flex min-h-10 w-[45%] min-w-0 items-center justify-center truncate rounded-lg border px-3 py-2 text-xs font-extrabold tracking-wide text-white transition-colors sm:min-h-11 sm:text-[13px] lg:w-auto lg:min-w-[9rem] lg:px-6";
  const active = "border-white bg-[#15803d] shadow-sm";
  const idle = "border-white/70 bg-[#0b1f4b]/45 text-white/95 hover:bg-[#0b1f4b]/65";
  return (
    <div role="tablist" className="mb-2.5 flex w-full items-center justify-center gap-3 sm:mb-3 lg:justify-start lg:gap-2">
      <button
        type="button"
        role="tab"
        aria-selected={mode === "cars"}
        onClick={() => onChange("cars")}
        className={cn(base, mode === "cars" ? active : idle)}
      >
        {carsLabel}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={mode === "tours"}
        onClick={() => onChange("tours")}
        onPointerEnter={onToursIntent}
        onFocus={onToursIntent}
        onTouchStart={onToursIntent}
        className={cn(base, mode === "tours" ? active : idle)}
      >
        {toursLabel}
      </button>
    </div>
  );
}
