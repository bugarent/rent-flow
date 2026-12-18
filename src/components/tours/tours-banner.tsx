import type { ReactNode } from "react";

/** World-tour collage. Text sits on a dark veil so it stays readable on every screen. */
export function ToursBanner({ children }: { children: ReactNode }) {
  return (
    <section className="relative isolate h-[18rem] overflow-hidden bg-[#06142f] min-[769px]:h-[26rem]">
      <picture aria-hidden className="absolute inset-0">
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-cover-sm.avif?v=3" type="image/avif" />
        <source media="(max-width: 768px)" srcSet="/images/tours/tour-cover-sm.webp?v=3" type="image/webp" />
        <source srcSet="/images/tours/tour-cover.avif?v=3" type="image/avif" />
        <img
          src="/images/tours/tour-cover.webp?v=3"
          alt=""
          width={1024}
          height={576}
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
      </picture>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#06142f]/35 via-[#06142f]/15 to-[#06142f]/25" />
      <div className="relative z-10 mx-auto flex h-full w-full max-w-6xl flex-col px-4 pb-20 pt-7 min-[769px]:pb-16 min-[769px]:pt-12">
        {children}
      </div>
    </section>
  );
}
