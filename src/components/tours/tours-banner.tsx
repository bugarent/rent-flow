import type { ReactNode } from "react";

/** One banner: hiking, horseback, jeep, rafting, and a mountain church, blended into a single picture. */
export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate min-h-[24rem] overflow-hidden bg-[#06142f] sm:min-h-[26rem]">
      <picture aria-hidden className="absolute inset-0">
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-hero-sm.avif" type="image/avif" />
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-hero-sm.webp" type="image/webp" />
        <source srcSet="/images/tours/tour-hero.avif" type="image/avif" />
        <img
          src="/images/tours/tour-hero.webp"
          alt=""
          width={1800}
          height={640}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[22%_center] sm:object-center"
        />
      </picture>
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-[#06142f]/92 via-[#06142f]/55 to-[#06142f]/28"
      />
      <div className="relative z-10 mx-auto flex min-h-[24rem] w-full max-w-6xl flex-col px-4 pb-24 pt-8 sm:min-h-[26rem] sm:pb-20 sm:pt-12">
        {children}
      </div>
    </section>
  );
}
