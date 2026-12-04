"use client";

import { useCallback, useEffect, useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { cn } from "@/lib/utils";

type AppRow = {
  id: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  parentPartnerId: string;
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
export function CountryCabinetsModeration({ className }: { className?: string }) {
  const [rows, setRows] = useState<AppRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(() => {
    fetch("/api/admin/country-cabinets", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "load failed");
        setRows(Array.isArray(data.applications) ? data.applications : []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "load failed"));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const act = async (id: string, action: "APPROVE" | "REJECT") => {
    setBusyId(id);
    setError("");
    try {
      const note =
        action === "REJECT" ? window.prompt("Rejection note (optional)") || "" : undefined;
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

  const pending = rows.filter((row) => row.status === "PENDING");
  if (!pending.length && !rows.length) return null;

  return (
    <section className={cn("rounded-xl border border-slate-200 bg-white p-4 shadow-sm", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#0b1f4b]">Country cabinets</h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">
          {pending.length} pending
        </span>
      </div>
      {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}
      {!pending.length ? (
        <p className="text-sm text-slate-500">No pending country-cabinet applications.</p>
      ) : (
        <ul className="space-y-2">
          {pending.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
                  <CountryFlag iso2={row.countryIso2} className="h-3.5 w-5" />
                  {row.countryName}
                  {row.unreadForAdmin ? (
                    <span className="rounded bg-red-100 px-1.5 text-[10px] font-extrabold text-red-700">NEW</span>
                  ) : null}
                </p>
                <p className="mt-0.5 truncate text-xs text-slate-600">
                  {row.parentCompanyName} · {row.parentEmail}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void act(row.id, "APPROVE")}
                  className="min-h-10 rounded-md bg-[#28a745] px-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busyId === row.id}
                  onClick={() => void act(row.id, "REJECT")}
                  className="min-h-10 rounded-md border border-red-200 bg-white px-3 text-sm font-bold text-red-700 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
