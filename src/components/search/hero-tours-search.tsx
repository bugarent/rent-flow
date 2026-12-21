"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { HeroQuickPills } from "@/components/search/hero-search-parts";
import { useTourPlaces } from "@/components/search/use-tour-places";
import { usePreferences } from "@/components/providers/preferences-context";
import { prefetchFullRoute } from "@/lib/client/prefetch-route";
import { placeLabel } from "@/lib/i18n/place-label";
import { uiText } from "@/lib/i18n/ui-text";
import { tourPlacePath } from "@/lib/tours/tour-public-paths";
import { cn } from "@/lib/utils";

const shellClass =
  "flex min-h-10 items-center gap-1.5 rounded-lg border border-white/60 bg-white/75 px-2 text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.08)] backdrop-blur-sm transition-colors focus-within:bg-white lg:min-h-11";
const labelClass =
  "mb-0.5 block text-left text-[10px] font-semibold leading-none text-white [text-shadow:0_1px_2px_rgba(2,6,23,0.7)] sm:text-[11px]";
const controlClass =
  "min-h-8 w-full min-w-0 bg-transparent text-sm font-medium text-slate-800 outline-none";

function todayIso() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Tours mode of the homepage search bar: destination, date and a green search button on one row. */
export function HeroToursSearch({ ctaClassName }: { ctaClassName: string }) {
  const router = useRouter();
  const { dictionary, locale } = usePreferences();
  const { places, loading } = useTourPlaces(true);
  const [place, setPlace] = useState("");
  const [date, setDate] = useState("");

  const sorted = useMemo(
    () => [...places].sort((a, b) => b.tourCount - a.tourCount || a.label.localeCompare(b.label)),
    [places],
  );
  // One destination per country per round, so the pills span the world.
  const pills = useMemo(() => {
    const queues = new Map<string, typeof sorted>();
    for (const p of sorted) {
      const iso = (p.countryIso2 || "").toUpperCase();
      queues.set(iso, [...(queues.get(iso) ?? []), p]);
    }
    const picked: Array<{ key: string; label: string }> = [];
    while (picked.length < 6 && [...queues.values()].some((q) => q.length)) {
      for (const queue of queues.values()) {
        const p = queue.shift();
        if (p && picked.length < 6) picked.push({ key: p.code, label: placeLabel(locale, p.label) });
      }
    }
    return picked;
  }, [sorted, locale]);

  const href = (code: string, day: string) => {
    const base = code ? tourPlacePath(code) : "/tours";
    return day ? `${base}?date=${encodeURIComponent(day)}` : base;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    router.push(href(place, date));
  };

  return (
    <form onSubmit={submit}>
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-end lg:gap-2">
        <label className="block min-w-0 lg:flex-[1.6_1_0%]">
          <span className={labelClass}>{dictionary.home.tourDestination}</span>
          <span className={shellClass}>
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1A3B5D]/80" aria-hidden />
            <select
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              aria-label={dictionary.home.tourDestination}
              className={cn(controlClass, "cursor-pointer")}
            >
              <option value="">
                {loading && !sorted.length
                  ? "…"
                  : uiText(locale, "All destinations", "ყველა მიმართულება", "Все направления")}
              </option>
              {sorted.map((p) => (
                <option key={p.code} value={p.code}>
                  {placeLabel(locale, p.label)}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="block min-w-0 lg:flex-1">
          <span className={labelClass}>{dictionary.home.tourDate}</span>
          <span className={shellClass}>
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-[#1A3B5D]/80" aria-hidden />
            <input
              type="date"
              value={date}
              min={todayIso()}
              onChange={(e) => setDate(e.target.value)}
              aria-label={dictionary.home.tourDate}
              className={controlClass}
            />
          </span>
        </label>
        <button
          type="submit"
          onPointerEnter={() => prefetchFullRoute(router, href(place, date))}
          className={cn(ctaClassName, "lg:w-auto lg:min-w-[11rem] lg:flex-none")}
        >
          {dictionary.home.tourSearchCta}
        </button>
      </div>
      <HeroQuickPills
        items={pills}
        activeKey={place}
        onPick={(code) => setPlace(code)}
        ariaLabel={dictionary.home.tourDestination}
      />
    </form>
  );
}
