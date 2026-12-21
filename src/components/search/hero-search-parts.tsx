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
    <div role="tablist" className="mb-3 flex w-full items-center justify-center gap-3 sm:mb-3.5 lg:justify-start lg:gap-2">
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

/** Quick destination pills under the search bar; one tap fills the matching field. */
export function HeroQuickPills({
  items,
  activeKey,
  onPick,
  ariaLabel,
}: {
  items: ReadonlyArray<{ key: string; label: string }>;
  activeKey?: string;
  onPick: (key: string) => void;
  ariaLabel: string;
}) {
  if (!items.length) return null;
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="mt-2.5 flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => {
        const on = item.key.toUpperCase() === (activeKey || "").toUpperCase();
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onPick(item.key)}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center rounded-full border px-3.5 text-xs font-bold transition-colors sm:text-[13px]",
              on
                ? "border-white bg-white text-[#0b1f4b]"
                : "border-white/50 bg-[#0b1f4b]/40 text-white hover:bg-[#0b1f4b]/65",
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
