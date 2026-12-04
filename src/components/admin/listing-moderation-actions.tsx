"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { ADMIN_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

type Labels = {
  details: string;
  approve: string;
  reject: string;
  delete: string;
  close: string;
  loading: string;
  rejectTitle: string;
  rejectHint: string;
  rejectPlaceholder: string;
  rejectConfirm: string;
  rejectRequired: string;
};

function actionLabels(locale: string): Labels {
  if (locale === "ka") {
    return {
      details: "დეტალები",
      approve: "თანხმობა",
      reject: "უარყოფა",
      delete: "წაშლა",
      close: "დახურვა",
      loading: "იტვირთება…",
      rejectTitle: "უარყოფის მიზეზი",
      rejectHint: "დაწერეთ კომენტარი — პარტნიორი დაინახავს განცხადების გვერდზე.",
      rejectPlaceholder: "მაგ.: ფოტოები არასაკმარისია / ფასი არასწორია…",
      rejectConfirm: "უარყოფა და გაგზავნა",
      rejectRequired: "კომენტარი სავალდებულოა",
    };
  }
  if (locale === "ru") {
    return {
      details: "Детали",
      approve: "Согласие",
      reject: "Отклонить",
      delete: "Удалить",
      close: "Закрыть",
      loading: "Загрузка…",
      rejectTitle: "Причина отклонения",
      rejectHint: "Комментарий увидит партнёр на странице объявления.",
      rejectPlaceholder: "Напр.: недостаточно фото / неверная цена…",
      rejectConfirm: "Отклонить и отправить",
      rejectRequired: "Комментарий обязателен",
    };
  }
  return {
    details: "Details",
    approve: "Approve",
    reject: "Reject",
    delete: "Delete",
    close: "Close",
    loading: "Loading…",
    rejectTitle: "Rejection reason",
    rejectHint: "This comment will be shown to the partner on the listing.",
    rejectPlaceholder: "e.g. photos insufficient / price incorrect…",
    rejectConfirm: "Reject and send",
    rejectRequired: "Comment is required",
  };
}

const btnBase =
  "inline-flex min-h-11 w-full items-center justify-center rounded-lg px-3 py-2.5 text-sm font-extrabold disabled:opacity-50 sm:min-h-10 sm:w-auto sm:px-3 sm:py-2 sm:text-xs sm:font-bold";

export function ListingModerationActions({
  carId,
  onDone,
}: {
  carId: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const { locale } = useAdminLocale();
  const labels = actionLabels(locale);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");

  const setStatus = async (status: "APPROVED" | "REJECTED", note?: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/cars/${encodeURIComponent(carId)}/moderate`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          ...(status === "REJECTED" ? { rejectionNote: note?.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setRejectOpen(false);
      setRejectNote("");
      if (onDone) onDone();
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(labels.delete + "?")) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/cars/${encodeURIComponent(carId)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed");
      if (onDone) onDone();
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
      <Link
        href={`${ADMIN_BASE}/moderation/listings/${encodeURIComponent(carId)}`}
        className={cn(btnBase, "bg-sky-600 text-white hover:bg-sky-500")}
      >
        {labels.details}
      </Link>
      <button
        type="button"
        disabled={loading}
        className={cn(btnBase, "bg-green-600 text-white hover:bg-green-500")}
        onClick={() => void setStatus("APPROVED")}
      >
        {loading ? labels.loading : labels.approve}
      </button>
      <button
        type="button"
        disabled={loading}
        className={cn(btnBase, "bg-amber-500 text-white hover:bg-amber-400")}
        onClick={() => {
          setError("");
          setRejectOpen(true);
        }}
      >
        {labels.reject}
      </button>
      <button
        type="button"
        disabled={loading}
        className={cn(
          btnBase,
          "mt-1 border border-red-200 bg-white text-red-700 hover:bg-red-50 sm:mt-0 sm:border-0 sm:bg-red-600 sm:text-white sm:hover:bg-red-500",
        )}
        onClick={() => void remove()}
      >
        {labels.delete}
      </button>
      {error ? <p className="w-full text-sm font-semibold text-red-700 sm:text-right sm:text-xs">{error}</p> : null}

      {rejectOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className={cn(
              "flex w-full max-h-[90dvh] flex-col rounded-t-2xl border border-slate-200 bg-white shadow-xl",
              "pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-xl sm:pb-5",
            )}
          >
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 sm:px-5">
              <h2 className="text-lg font-extrabold text-[#0b1f4b]">{labels.rejectTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{labels.rejectHint}</p>
              <textarea
                value={rejectNote}
                onChange={(e) => setRejectNote(e.target.value)}
                rows={4}
                className="mt-3 w-full rounded-md border border-slate-300 px-3 py-3 text-base sm:py-2 sm:text-sm"
                placeholder={labels.rejectPlaceholder}
                autoFocus
              />
              {error ? <p className="mt-2 text-sm font-semibold text-red-700">{error}</p> : null}
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-100 px-4 pt-3 sm:flex-row sm:flex-wrap sm:px-5">
              <button
                type="button"
                disabled={loading || !rejectNote.trim()}
                onClick={() => void setStatus("REJECTED", rejectNote)}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-red-600 px-4 py-3 text-sm font-extrabold text-white disabled:opacity-60 sm:min-h-11 sm:w-auto sm:py-2"
              >
                {labels.rejectConfirm}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setRejectOpen(false);
                  setRejectNote("");
                  setError("");
                }}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 sm:w-auto"
              >
                {labels.close}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
