"use client";

import { useState } from "react";
import { BrandPhotoFallback } from "@/components/brand/brand-photo-fallback";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { requestAdminUnreadRefresh } from "@/lib/admin/admin-unread-events";
import { displayImageUrl } from "@/lib/media/display-image";
import { uiText } from "@/lib/i18n/ui-text";

export type ModerationTourListingView = {
  id: string;
  slug: string;
  status: string;
  title: string;
  locationName: string;
  countryName: string;
  priceEur: number;
  partnerId: string;
  partnerName: string;
  partnerCode: string;
  imageUrl: string;
  summary: string;
};

export function TourListingModerationCard({
  tour,
  onDone,
}: {
  tour: ModerationTourListingView;
  onDone: () => void;
}) {
  const { locale } = useAdminLocale();
  const tx = (en: string, ka: string, ru: string) => uiText(locale, en, ka, ru);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const price = Number.isInteger(tour.priceEur) ? `€${tour.priceEur}` : `€${tour.priceEur.toFixed(2)}`;

  const moderate = async (status: "APPROVED" | "REJECTED", note?: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/tour-listings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: tour.id,
          status,
          ...(status === "REJECTED" ? { rejectionNote: note?.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Failed");
      setRejectOpen(false);
      setRejectNote("");
      requestAdminUnreadRefresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(tx("Delete this tour?", "წავშალოთ ეს ტური?", "Удалить этот тур?"))) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/tour-listings?id=${encodeURIComponent(tour.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Failed");
      requestAdminUnreadRefresh();
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <article className="flex flex-col gap-3 rounded-xl border-2 border-amber-400 bg-amber-50/80 p-3 shadow-sm sm:flex-row sm:items-start">
      <div className="h-20 w-full shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-amber-200 sm:h-16 sm:w-24">
        {tour.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={displayImageUrl(tour.imageUrl, 128)}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <BrandPhotoFallback />
        )}
      </div>
      <div className="min-w-0 flex-1 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[10px] font-extrabold uppercase tracking-wide text-amber-800">{tour.status}</p>
          {tour.status === "PENDING" ? (
            <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
              {tx("New tour", "ახალი ტური", "Новый тур")}
            </span>
          ) : (
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-extrabold text-amber-950">
              {tx("Tour change", "ტურის ცვლილება", "Изменение тура")}
            </span>
          )}
        </div>
        <p className="break-words text-base font-extrabold text-[#0b1f4b]">{tour.title}</p>
        <p className="text-sm font-semibold text-slate-700">
          {[tour.locationName, tour.countryName].filter(Boolean).join(", ") || "—"} · {price}
        </p>
        {tour.summary ? <p className="mt-1 line-clamp-3 text-sm text-slate-600">{tour.summary}</p> : null}
        <p className="mt-1 truncate text-xs text-slate-500">
          {tour.partnerName}
          {tour.partnerCode ? ` · ${tour.partnerCode}` : ""}
        </p>
      </div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto sm:justify-end">
        <button
          type="button"
          disabled={loading}
          className="min-h-10 rounded-lg bg-green-600 px-3 py-2 text-xs font-bold text-white hover:bg-green-500 disabled:opacity-50"
          onClick={() => void moderate("APPROVED")}
        >
          {tx("Approve", "თანხმობა", "Согласие")}
        </button>
        <button
          type="button"
          disabled={loading}
          className="min-h-10 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-white hover:bg-amber-400 disabled:opacity-50"
          onClick={() => {
            setError("");
            setRejectOpen(true);
          }}
        >
          {tx("Reject", "უარყოფა", "Отклонить")}
        </button>
        <button
          type="button"
          disabled={loading}
          className="min-h-10 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-50"
          onClick={() => void remove()}
        >
          {tx("Delete", "წაშლა", "Удалить")}
        </button>
        {error ? <p className="w-full text-xs font-semibold text-red-700 sm:text-right">{error}</p> : null}
      </div>

      {rejectOpen ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
            <h2 className="text-lg font-extrabold text-[#0b1f4b]">{tx("Rejection reason", "უარყოფის მიზეზი", "Причина отклонения")}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {tx(
                "The partner will see this comment on the tour.",
                "ამ კომენტარს პარტნიორი ტურზე დაინახავს.",
                "Партнёр увидит этот комментарий на туре.",
              )}
            </p>
            <textarea
              value={rejectNote}
              onChange={(event) => setRejectNote(event.target.value)}
              rows={4}
              className="mt-3 w-full rounded-md border border-slate-300 px-3 py-2 text-base"
              placeholder={tx("e.g. photos insufficient / price incorrect…", "მაგ.: ფოტოები არასაკმარისია / ფასი არასწორია…", "Напр.: недостаточно фото / неверная цена…")}
              autoFocus
            />
            {error ? <p className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={loading || !rejectNote.trim()}
                onClick={() => void moderate("REJECTED", rejectNote)}
                className="min-h-10 rounded-lg bg-red-600 px-4 py-2 text-sm font-extrabold text-white disabled:opacity-60"
              >
                {tx("Reject and send", "უარყოფა და გაგზავნა", "Отклонить и отправить")}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setRejectOpen(false);
                  setRejectNote("");
                  setError("");
                }}
                className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700"
              >
                {tx("Close", "დახურვა", "Закрыть")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </article>
  );
}
