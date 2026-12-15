"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { ADMIN_BASE } from "@/lib/routes";
import { cn } from "@/lib/utils";

type AppRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  parentPartnerId: string;
  parentPartnerCode: string | null;
  parentEmail: string;
  parentCompanyName: string;
  countryIso2: string;
  countryName: string;
  childPartnerId: string | null;
  rejectionNote: string | null;
  unreadForAdmin: number;
  createdAt: string;
};

/** Admin queue for partner country-cabinet clone applications. */
export function CountryCabinetsModeration({
  className,
  embedded = false,
  countOnly = false,
  onPendingCountChange,
}: {
  className?: string;
  /** When true, skip outer yellow chrome (parent provides the merged panel). */
  embedded?: boolean;
  /** Fetch + report pending count only — no UI (keeps hub badge in sync when panel is hidden). */
  countOnly?: boolean;
  onPendingCountChange?: (count: number) => void;
}) {
  const { locale } = useAdminLocale();
  const [rows, setRows] = useState<AppRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  const copy = {
    title: uiText(locale, "Country addition", "ქვეყნის დამატება", "Добавление страны"),
    pending: uiText(locale, "pending", "მოლოდინში", "ожидает"),
    empty: uiText(
      locale,
      "No pending country-addition requests.",
      "ქვეყნის დამატების მოთხოვნა მოლოდინში არ არის.",
      "Нет заявок на добавление страны.",
    ),
    approve: uiText(locale, "Approve", "დამტკიცება", "Одобрить"),
    reject: uiText(locale, "Reject", "უარყოფა", "Отклонить"),
    details: uiText(locale, "Details", "დეტალები", "Детали"),
    partnerNo: uiText(locale, "Partner no.", "პარტნიორის ნომერი", "Номер партнёра"),
    rejectPrompt: uiText(
      locale,
      "Rejection note (optional)",
      "უარყოფის შენიშვნა (არასავალდებულო)",
      "Примечание об отклонении (необязательно)",
    ),
  };

  const reload = useCallback(() => {
    fetch("/api/admin/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "load failed");
        setRows(Array.isArray(data.applications) ? data.applications : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "load failed"))
      .finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const pending = rows.filter((row) => row.status === "PENDING");

  useEffect(() => {
    onPendingCountChange?.(pending.length);
  }, [pending.length, onPendingCountChange]);

  const act = async (id: string, action: "APPROVE" | "REJECT") => {
    setBusyId(id);
    setError("");
    try {
      const note =
        action === "REJECT" ? window.prompt(copy.rejectPrompt) || "" : undefined;
      const res = await fetch("/api/admin/country-cabinets", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "update failed");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "update failed");
    } finally {
      setBusyId(null);
    }
  };

  if (countOnly) return null;

  if (!embedded && !pending.length && !rows.length && loaded) return null;

  const body = (
    <>
      {!embedded ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-amber-950">{copy.title}</h2>
          <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">
            {pending.length} {copy.pending}
          </span>
        </div>
      ) : (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-amber-950">{copy.title}</h3>
          <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-extrabold text-amber-950">
            {pending.length} {copy.pending}
          </span>
        </div>
      )}
      {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}
      {!pending.length ? (
        <p className="text-sm text-amber-900/70">{copy.empty}</p>
      ) : (
        <ul className="space-y-2">
          {pending.map((row) => {
            const detailsHref = `${ADMIN_BASE}/moderation/partners/${encodeURIComponent(row.parentPartnerId)}?returnTab=primary`;
            return (
              <li
                key={row.id}
                className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-white/90 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-amber-950">
                    <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                    {row.countryName}
                    {row.unreadForAdmin ? (
                      <span className="rounded bg-red-100 px-1.5 text-[10px] font-extrabold text-red-700">
                        NEW
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-amber-900/80">
                    {row.parentCompanyName} · {row.parentEmail}
                  </p>
                  {row.parentPartnerCode ? (
                    <p className="mt-1">
                      <Link
                        href={detailsHref}
                        className="font-mono text-sm font-extrabold text-amber-900 hover:underline"
                        title={copy.partnerNo}
                      >
                        {row.parentPartnerCode}
                      </Link>
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={detailsHref}
                    className="inline-flex min-h-10 items-center rounded-md border border-[#0b1f4b]/25 bg-white px-3 text-sm font-bold text-[#0b1f4b] hover:bg-slate-50"
                  >
                    {copy.details}
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void act(row.id, "APPROVE")}
                    className="min-h-10 rounded-md bg-[#28a745] px-3 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {copy.approve}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => void act(row.id, "REJECT")}
                    className="min-h-10 rounded-md border border-red-200 bg-white px-3 text-sm font-bold text-red-700 disabled:opacity-50"
                  >
                    {copy.reject}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );

  if (embedded) {
    return <div className={cn(className)}>{body}</div>;
  }

  return (
    <section
      className={cn(
        "rounded-xl border-2 border-amber-300 bg-amber-50 p-3 shadow-sm sm:p-4",
        className,
      )}
    >
      {body}
    </section>
  );
}
