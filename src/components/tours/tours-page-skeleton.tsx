import { ToursBanner } from "@/components/tours/tours-banner";
import { uiText } from "@/lib/i18n/ui-text";
import { toursCatalogHeading, toursHeroImageAlt, toursHeroSubtitle, toursHeroTitle } from "@/lib/tours/tours-page-copy";

const fieldClass =
  "w-full min-h-11 rounded-lg border border-slate-200 bg-white px-3 text-base text-slate-900";

/** First paint of /tours. Same frame as the real page, without waiting on partner data. */
export function ToursPageSkeleton({ locale }: { locale: string }) {
  return (
    <div className="min-w-0 bg-white">
      <ToursBanner imageAlt={toursHeroImageAlt(locale)}>
        {/* Avoid a real <h1> here — /tours/loading.tsx also wraps detail pages and would steal the first heading. */}
        <p
          role="status"
          className="max-w-3xl text-2xl font-extrabold leading-tight text-white [text-shadow:0_2px_10px_rgba(2,6,23,0.65)] sm:text-3xl md:text-4xl"
        >
          {toursHeroTitle(locale)}
        </p>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/95 [text-shadow:0_1px_6px_rgba(2,6,23,0.7)] sm:text-base">
          {toursHeroSubtitle(locale)}
        </p>
      </ToursBanner>
      <form
        action="/tours"
        method="get"
        className="relative z-10 -mt-24 mx-auto grid w-[calc(100%-2rem)] max-w-3xl grid-cols-1 gap-3 rounded-2xl border-2 border-[#0b1f4b] bg-white p-3 shadow-xl min-[769px]:-mt-16 min-[769px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] min-[769px]:items-end min-[769px]:p-4"
      >
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-bold text-slate-600">
            {uiText(locale, "Destination", "მიმართულება", "Направление")}
          </span>
          <select name="place" defaultValue="" className={fieldClass} aria-label={uiText(locale, "Destination", "მიმართულება", "Направление")}>
            <option value="">{uiText(locale, "All destinations", "ყველა მიმართულება", "Все направления")}</option>
          </select>
        </label>
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-bold text-slate-600">
            {uiText(locale, "Date", "თარიღი", "Дата")}
          </span>
          <input
            type="date"
            name="date"
            className={fieldClass}
            aria-label={uiText(locale, "Date", "თარიღი", "Дата")}
          />
        </label>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#15803d] px-4 text-sm font-extrabold text-white"
        >
          {uiText(locale, "Search tours", "ტურების ძებნა", "Искать туры")}
        </button>
      </form>
      <div className="mx-auto w-full max-w-6xl px-4 pb-6 pt-5 sm:pb-8 sm:pt-6">
        <section>
          <h2 className="text-xl font-extrabold leading-snug text-[#0b1f4b] sm:text-2xl">{toursCatalogHeading(locale)}</h2>
          <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-hidden>
            {Array.from({ length: 4 }, (_, index) => (
              <li key={index} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="aspect-[16/10] animate-pulse bg-slate-100" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
