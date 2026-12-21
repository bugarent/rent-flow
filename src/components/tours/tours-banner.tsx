import type { ReactNode } from "react";

/**
 * One hiking photo for the tours hero. A light left veil keeps the white title
 * readable; the mountains stay bright. The bottom edge is straight so the
 * search card can overlap it.
 */
export function ToursBanner({ children, imageAlt }: { children: ReactNode; imageAlt: string }) {
  return (
    <section className="relative isolate h-[17rem] overflow-hidden bg-[#12304f] min-[769px]:h-[21rem]">
      <picture className="pointer-events-none absolute inset-0">
        <source srcSet="/images/tours/tour-hike.avif" type="image/avif" />
        <img
          src="/images/tours/tour-hike.webp"
          alt={imageAlt}
          width={1400}
          height={934}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[center_42%]"
        />
      </picture>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071426]/55 via-[#071426]/14 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071426]/55 via-[#071426]/10 to-transparent"
      />
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-4 pb-16 pt-[4.5rem] min-[769px]:pb-14 min-[769px]:pt-28">
        {children}
      </div>
    </section>
  );
}
