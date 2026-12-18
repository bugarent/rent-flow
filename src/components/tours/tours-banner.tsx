import type { ReactNode } from "react";

/**
 * One adventure photo for the tours hero. The left veil keeps the white title
 * readable; the right side of the canyon stays bright. A white diagonal closes
 * the hero into the page below. The search card sits above this layer.
 */
export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate h-[18rem] overflow-hidden bg-[#12304f] min-[769px]:h-[26rem]">
      <picture aria-hidden className="pointer-events-none absolute inset-0">
        <source srcSet="/images/tours/tour-jeep.avif" type="image/avif" />
        <img
          src="/images/tours/tour-jeep.webp"
          alt=""
          width={1400}
          height={934}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[center_22%]"
        />
      </picture>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071426]/58 via-[#071426]/16 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071426]/18 via-transparent to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-24 bg-white min-[769px]:h-20"
        style={{ clipPath: "polygon(0 100%, 100% 0, 100% 100%)" }}
      />
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-4 pb-20 pt-7 min-[769px]:pb-16 min-[769px]:pt-12">
        {children}
      </div>
    </section>
  );
}
