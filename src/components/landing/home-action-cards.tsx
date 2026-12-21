"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePreferences } from "@/components/providers/preferences-context";
import { homeMarketplaceCopy } from "@/lib/i18n/home-marketplace-copy";

const CARDS = [
  { href: "#home-search", image: "/images/hero-tarmac-sm.webp", position: "object-[72%_55%]" },
  { href: "/tours", image: "/images/tours/tour-relax.card.webp", position: "object-center" },
  { href: "/locations", image: "/images/tours/places/acropolis.card.webp", position: "object-center" },
] as const;

/** Three action cards under the hero: airport car rental, tours, destinations worldwide. */
export function HomeActionCards() {
  const { locale } = usePreferences();
  const copy = homeMarketplaceCopy(locale);
  return (
    <section aria-label="RentAirportCars" className="bg-slate-50 px-3 py-8 sm:px-4 sm:py-12">
      <ul className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3 lg:gap-6">
        {CARDS.map((card, index) => {
          const text = copy.actionCards[index];
          if (!text) return null;
          return (
            <li key={card.href} className="min-w-0">
              <Link
                href={card.href}
                className="group relative isolate flex h-56 min-w-0 flex-col justify-end overflow-hidden rounded-2xl bg-[#0b1f4b] p-5 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg sm:h-64"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={card.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={`absolute inset-0 -z-10 h-full w-full object-cover ${card.position} transition duration-500 group-hover:scale-105`}
                />
                <span
                  aria-hidden
                  className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071426]/90 via-[#071426]/45 to-[#071426]/10"
                />
                <span className="break-words text-xl font-extrabold leading-snug">{text.title}</span>
                <span className="mt-1 text-sm leading-snug text-white/85">{text.body}</span>
                <span className="mt-3 inline-flex items-center gap-2 text-sm font-bold text-white">
                  {text.cta}
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
