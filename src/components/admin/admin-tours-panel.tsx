"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BrandPhotoFallback } from "@/components/brand/brand-photo-fallback";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { displayImageUrl } from "@/lib/media/display-image";
import { ADMIN_BASE } from "@/lib/routes";
import type { AdminTourRow } from "@/lib/server/load-admin-tours";

function money(n: number) {
  return `€${n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function statusClass(status: string) {
  const s = status.toUpperCase();
  if (s === "APPROVED") return "bg-emerald-100 text-emerald-800";
  if (s === "PENDING" || s === "PENDING_REMODERATION") return "bg-amber-100 text-amber-900";
  if (s === "REJECTED" || s === "HIDDEN") return "bg-rose-100 text-rose-800";
  if (s === "DRAFT") return "bg-slate-100 text-slate-600";
  return "bg-sky-100 text-sky-800";
}

function normalizeQuery(q: string) {
  return q.trim().toLowerCase().replace(/[\s\-_.]/g, "");
}

const COL = "grid grid-cols-[4.5rem_7rem_8.5rem_minmax(0,1fr)_auto] items-center gap-x-3";

export function AdminToursPanel({ tours, dbOffline }: { tours: AdminTourRow[]; dbOffline?: boolean }) {
  const { locale } = useAdminLocale();
  const tx = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
  const [rows, setRows] = useState(tours);
  const [source, setSource] = useState(tours);
  if (source !== tours) {
    setSource(tours);
    setRows(tours);
  }
  const [numberDraft, setNumberDraft] = useState("");
  const [partnerDraft, setPartnerDraft] = useState("");
  const [numberQuery, setNumberQuery] = useState("");
  const [partnerQuery, setPartnerQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const numberNorm = normalizeQuery(numberQuery);
  const partnerNorm = normalizeQuery(partnerQuery);
  const filtered = useMemo(
    () =>
      rows.filter((tour) => {
        if (numberNorm && !normalizeQuery(tour.listingNumber).includes(numberNorm)) return false;
        if (!partnerNorm) return true;
        const hay = [tour.partnerCode, tour.fleetPartnerCode, tour.partnerName, tour.partnerId]
          .map(normalizeQuery)
          .join(" ");
        return hay.includes(partnerNorm);
      }),
    [rows, numberNorm, partnerNorm],
  );

  const removeTour = async (tour: AdminTourRow) => {
    if (!window.confirm(`${tx("Delete this tour?", "ნამდვილად გსურთ ამ ტურის წაშლა?", "Удалить этот тур?")} (${tour.listingNumber})`)) {
      return;
    }
    setDeletingId(tour.id);
    setDeleteError("");
    try {
      const url =
        tour.source === "car"
          ? `/api/cars/${encodeURIComponent(tour.id)}`
          : `/api/admin/tour-listings?id=${encodeURIComponent(tour.id)}`;
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : tx("Could not delete tour.", "ტურის წაშლა ვერ მოხერხდა.", "Не удалось удалить тур."));
      }
      setRows((prev) => prev.filter((row) => row.id !== tour.id));
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : tx("Could not delete tour.", "ტურის წაშლა ვერ მოხერხდა.", "Не удалось удалить тур."));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-3xl font-extrabold text-[#0b1f4b]">{tx("Tours", "ტურები", "Туры")}</h1>
        <p className="mt-1 text-sm text-slate-600">
          {tx(
            "Registered tours. Each tour has its own number, starting at 1000.",
            "რეგისტრირებული ტურები. თითოეულ ტურს აქვს საკუთარი ნომერი, რომელიც 1000-ით იწყება.",
            "Зарегистрированные туры. У каждого тура свой номер, начиная с 1000.",
          )}
        </p>
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          setNumberQuery(numberDraft);
          setPartnerQuery(partnerDraft);
        }}
      >
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
          {tx("Tour number", "ტურის ნომერი", "Номер тура")}
          <input
            value={numberDraft}
            onChange={(e) => setNumberDraft(e.target.value)}
            placeholder="1000"
            inputMode="numeric"
            className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-[#0b1f4b]"
          />
        </label>
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
          {tx("Partner number", "პარტნიორის ნომერი", "Номер партнёра")}
          <input
            value={partnerDraft}
            onChange={(e) => setPartnerDraft(e.target.value)}
            placeholder="TOUR-…"
            className="mt-1 min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base text-[#0b1f4b]"
          />
        </label>
        <button
          type="submit"
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#0b1f4b] px-4 text-sm font-bold text-white"
        >
          {tx("Search", "ძებნა", "Поиск")}
        </button>
        <p className="text-sm font-semibold text-slate-600 sm:ms-auto">
          {filtered.length} {tx("tours", "ტური", "туров")}
        </p>
      </form>

      {dbOffline ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {tx(
            "The database is temporarily unavailable, so some tours may be missing. Refresh in a moment.",
            "ბაზა დროებით მიუწვდომელია, ამიტომ ზოგი ტური შეიძლება არ ჩანდეს. ცოტა ხანში განაახლეთ გვერდი.",
            "База временно недоступна, поэтому часть туров может не отображаться. Обновите страницу чуть позже.",
          )}
        </p>
      ) : null}

      {deleteError ? <p className="text-sm font-semibold text-rose-700">{deleteError}</p> : null}

      <div className={`${COL} hidden rounded-lg bg-[#0b1f4b] px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-white sm:grid`}>
        <span>{tx("Photo", "ფოტო", "Фото")}</span>
        <span>{tx("Tour number", "ტურის ნომერი", "Номер тура")}</span>
        <span>{tx("Partner number", "პარტნიორის ნომერი", "Номер партнёра")}</span>
        <span>{tx("Tour", "ტური", "Тур")}</span>
        <span className="text-end">{tx("Action", "მოქმედება", "Действие")}</span>
      </div>

      {filtered.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-6 text-sm text-slate-600">
          {rows.length
            ? tx("No tours match this search.", "ამ ძებნით ტური არ მოიძებნა.", "По этому запросу туров нет.")
            : tx("No tours yet.", "ტურები ჯერ არ არის.", "Туров пока нет.")}
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map((tour) => (
            <article
              key={tour.id}
              className={`${COL} rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm max-sm:!flex max-sm:!grid-cols-none max-sm:flex-col max-sm:items-stretch max-sm:gap-2 max-sm:px-2.5`}
            >
              <div className="h-12 w-[4.5rem] shrink-0 overflow-hidden rounded bg-slate-100 ring-1 ring-slate-200">
                {tour.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={displayImageUrl(tour.photoUrl, 128)}
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <BrandPhotoFallback />
                )}
              </div>
              <div className="min-w-0 leading-tight">
                <p className="mb-0.5 text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                  {tx("Tour number", "ტურის ნომერი", "Номер тура")}
                </p>
                <p className="truncate font-mono text-xs font-black tracking-wide text-[#0b1f4b]">{tour.listingNumber}</p>
              </div>
              <div className="min-w-0 leading-tight">
                <p className="mb-0.5 text-[10px] font-bold uppercase text-slate-400 sm:hidden">
                  {tx("Partner number", "პარტნიორის ნომერი", "Номер партнёра")}
                </p>
                <div className="flex min-w-0 flex-col items-start gap-0.5">
                  {tour.partnerCode && tour.tourPartnerDetailId ? (
                    <Link
                      href={`${ADMIN_BASE}/partners/${encodeURIComponent(tour.tourPartnerDetailId)}?returnTab=tour`}
                      title={tour.partnerName}
                      className="inline-flex min-h-10 items-center font-mono text-xs font-black tracking-wide text-[#1d6fe8] underline-offset-2 hover:underline"
                    >
                      {tour.partnerCode}
                    </Link>
                  ) : (
                    <p className="font-mono text-xs font-black tracking-wide text-[#0b1f4b]">{tour.partnerCode || "—"}</p>
                  )}
                  {tour.fleetPartnerCode ? (
                    tour.fleetPartnerDetailId ? (
                      <Link
                        href={`${ADMIN_BASE}/partners/${encodeURIComponent(tour.fleetPartnerDetailId)}?tab=cars`}
                        title={tour.partnerName}
                        className="inline-flex min-h-10 items-center font-mono text-xs font-black tracking-wide text-[#1d6fe8] underline-offset-2 hover:underline"
                      >
                        {tour.fleetPartnerCode}
                      </Link>
                    ) : (
                      <p className="font-mono text-xs font-black tracking-wide text-[#0b1f4b]">{tour.fleetPartnerCode}</p>
                    )
                  ) : null}
                </div>
              </div>
              <div className="min-w-0 leading-tight">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <p className="break-words text-sm font-extrabold text-[#0b1f4b]">{tour.title}</p>
                  <span className={`rounded-full px-1.5 py-px text-[9px] font-extrabold uppercase leading-none ${statusClass(tour.status)}`}>
                    {tour.status}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs font-semibold text-slate-600">
                  {tour.location}
                  <span className="ms-2 font-medium text-slate-400">
                    {tx("Partner", "პარტნიორი", "Партнёр")}: {tour.partnerName}
                  </span>
                </p>
                <p className="mt-0.5 text-xs font-bold text-sky-700">{money(tour.priceEur)}</p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 justify-self-end">
                {tour.source === "car" ? (
                  <Link
                    href={`${ADMIN_BASE}/moderation/listings/${encodeURIComponent(tour.id)}`}
                    className="inline-flex min-h-10 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0b1f4b] hover:bg-slate-50"
                  >
                    {tx("Details", "დეტალები", "Детали")}
                  </Link>
                ) : tour.partnerDetailId ? (
                  <Link
                    href={`${ADMIN_BASE}/partners/${encodeURIComponent(tour.partnerDetailId)}`}
                    className="inline-flex min-h-10 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0b1f4b] hover:bg-slate-50"
                  >
                    {tx("Details", "დეტალები", "Детали")}
                  </Link>
                ) : null}
                <button
                  type="button"
                  disabled={deletingId === tour.id}
                  onClick={() => void removeTour(tour)}
                  className="inline-flex min-h-10 items-center rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                >
                  {deletingId === tour.id ? "…" : tx("Delete", "წაშლა", "Удалить")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
