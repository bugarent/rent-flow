import type { ReactNode } from "react";

/** Eight tour photos in one collage: jeep, horses, rafting, hiking, a monument, a city, a cave, and a lake. */
export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate aspect-[828/1100] w-full overflow-hidden bg-[#06142f] min-[769px]:aspect-[1600/460]">
      <picture aria-hidden className="absolute inset-0">
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-hero-sm.avif" type="image/avif" />
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-hero-sm.webp" type="image/webp" />
        <source srcSet="/images/tours/tour-hero.avif" type="image/avif" />
        <img
          src="/images/tours/tour-hero.webp"
          alt=""
          width={1600}
          height={460}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      </picture>
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-[#06142f]/80 via-[#06142f]/42 to-[#06142f]/38"
      />
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-4 pb-28 pt-8 min-[769px]:pb-20 min-[769px]:pt-10">
        {children}
      </div>
    </section>
  );
}
