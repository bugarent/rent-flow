import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const SHOTS = [
  { webp: "/images/tours/tour-relax.webp", avif: "/images/tours/tour-relax.avif", className: "col-span-2 sm:row-span-2" },
  { webp: "/images/tours/tour-hike.webp", avif: "/images/tours/tour-hike.avif", className: "" },
  { webp: "/images/tours/tour-jeep.webp", avif: "/images/tours/tour-jeep.avif", className: "" },
  {
    webp: "/images/tours/tour-active.webp",
    avif: "/images/tours/tour-active.avif",
    className: "col-span-2 hidden sm:block",
  },
] as const;

/** Collage of rest, travel, hiking, jeep and active trips behind the tours search. */
export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate min-h-[24rem] overflow-hidden bg-[#06142f] sm:min-h-[26rem]">
      <div aria-hidden className="absolute inset-0 grid grid-cols-2 grid-rows-[1.15fr_1fr] gap-0.5 sm:grid-cols-4 sm:grid-rows-2">
        {SHOTS.map((shot) => (
          <div key={shot.webp} className={cn("relative min-h-0 overflow-hidden", shot.className)}>
            <picture>
              <source srcSet={shot.avif} type="image/avif" />
              <img
                src={shot.webp}
                alt=""
                width={960}
                height={720}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </picture>
          </div>
        ))}
      </div>
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-[#06142f]/92 via-[#06142f]/62 to-[#06142f]/35"
      />
      <div className="relative z-10 mx-auto flex min-h-[24rem] w-full max-w-6xl flex-col px-4 pb-24 pt-8 sm:min-h-[26rem] sm:pb-20 sm:pt-12">
        {children}
      </div>
    </section>
  );
}
