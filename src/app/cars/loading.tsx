/** Shown at once while the search results load, so the page is never a blank white screen. */
export default function CarsLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6" aria-busy="true" aria-live="polite">
      <div className="mb-4 h-12 w-full animate-pulse rounded-xl bg-slate-200/70" aria-hidden />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-hidden>
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="aspect-[4/3] w-full animate-pulse bg-slate-200/70" />
            <div className="space-y-2.5 p-3">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
              <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-9 w-full animate-pulse rounded-lg bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
