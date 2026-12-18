import type { ReactNode } from "react";

/** Four world scenes. Each photo is positioned so the subject stays in frame. */
const PANELS = [
  { name: "city", position: "object-[center_58%]" },
  { name: "hike", position: "object-[center_46%]" },
  { name: "jeep", position: "object-[center_62%]" },
  { name: "sea", position: "object-[center_42%]" },
] as const;

export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate h-[18rem] overflow-hidden bg-[#12304f] min-[769px]:h-[26rem]">
      <div aria-hidden className="absolute inset-0 grid grid-cols-4">
        {PANELS.map((panel) => (
          <picture key={panel.name} className="relative block h-full min-w-0 overflow-hidden">
            <source srcSet={`/images/tours/cover-${panel.name}.avif?v=7`} type="image/avif" />
            <img
              src={`/images/tours/cover-${panel.name}.webp?v=7`}
              alt=""
              width={800}
              height={1067}
              fetchPriority="high"
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover ${panel.position}`}
            />
          </picture>
        ))}
      </div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#071426]/50 via-[#071426]/16 to-[#071426]/8" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#071426]/24 via-transparent to-[#071426]/16" />
      <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-4">
        <span className="border-r-2 border-white/90" />
        <span className="border-r-2 border-white/90" />
        <span className="border-r-2 border-white/90" />
        <span />
      </div>
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-4 pb-20 pt-7 min-[769px]:pb-16 min-[769px]:pt-12">
        {children}
      </div>
    </section>
  );
}
