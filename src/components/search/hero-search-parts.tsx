"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { prefetchFullRoute, useIntentPrefetch } from "@/lib/client/prefetch-route";
import { cn } from "@/lib/utils";

/**
 * Cars / Tours switch above the homepage search bar. "Cars" is the current page;
 * "Tours" is a real link to `/tours` (prefetched on mount + on hover/touch) so the
 * tours page opens on the first click.
 */
export function HeroModeTabs({
  carsLabel,
  toursLabel,
  toursHref = "/tours",
}: {
  carsLabel: string;
  toursLabel: string;
  toursHref?: string;
}) {
  const router = useRouter();
  const prefetch = useIntentPrefetch();

  useEffect(() => {
    const id = window.setTimeout(() => prefetchFullRoute(router, toursHref), 0);
    return () => window.clearTimeout(id);
  }, [router, toursHref]);

  const base =
    "box-border inline-flex min-h-10 w-[45%] min-w-0 items-center justify-center truncate rounded-lg border px-3 py-2 text-xs font-extrabold tracking-wide text-white transition-colors sm:min-h-11 sm:text-[13px] lg:w-auto lg:min-w-[9rem] lg:px-6";
  const active = "border-white bg-[#15803d] shadow-sm";
  const idle = "border-white/70 bg-[#0b1f4b]/45 text-white/95 hover:bg-[#0b1f4b]/65";
  return (
    <div className="mb-2.5 flex w-full items-center justify-center gap-3 sm:mb-3 lg:justify-start lg:gap-2">
      <span aria-current="page" className={cn(base, active)}>
        {carsLabel}
      </span>
      <Link href={toursHref} prefetch {...prefetch(toursHref)} className={cn(base, idle)}>
        {toursLabel}
      </Link>
    </div>
  );
}
