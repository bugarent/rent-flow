"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { HomeSectionHeading } from "@/components/landing/home-section-heading";
import { usePreferences } from "@/components/providers/preferences-context";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";

/** Invitation for car fleets and tour operators anywhere in the world to join as partners. */
export function HomePartnerCta() {
  const { locale } = usePreferences();
  const copy = homeMarketplaceCopy(locale);
  return (
    <section id="for-partners" className="scroll-mt-24 bg-white px-3 py-10 sm:px-4 sm:py-14">
      <div className="relative mx-auto w-full min-w-0 max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1f4b] via-[#123a6b] to-[#0b1f4b] p-6 shadow-[0_16px_48px_rgba(11,31,75,0.28)] sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12">
          <div className="min-w-0">
            <HomeSectionHeading
              tone="dark"
              eyebrow={copy.partnerEyebrow}
              title={copy.partnerTitle}
              subtitle={copy.partnerBody}
            />
            <div className="-mt-2 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                href="/become-partner"
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[#22c55e] px-6 text-base font-bold text-white hover:bg-[#16a34a]"
              >
                {copy.partnerFleetCta}
              </Link>
              <Link
                href="/become-partner"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white/40 px-6 text-base font-bold text-white hover:bg-white/10"
              >
                {copy.partnerToursCta}
              </Link>
            </div>
          </div>
          <ul className="min-w-0 space-y-3 rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-sm">
            {copy.partnerBullets.map((line) => (
              <li key={line} className="flex items-start gap-3 text-sm font-semibold text-white sm:text-base">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#22c55e] text-white">
                  <Check className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0">{line}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
