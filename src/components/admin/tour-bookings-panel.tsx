"use client";

import { useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";

export type AdminTourBookingRow = {
  id: string;
  reference: string;
  tourTitle: string;
  locationName: string;
  tourDate: string;
  timeslot: string;
  language: string;
  ticketTitle: string;
  guests: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  totalEur: number;
  partnerCode: string;
  status: string;
};

export function TourBookingsPanel({ initial }: { initial: AdminTourBookingRow[] }) {
  const { locale } = useAdminLocale();
  const [rows, setRows] = useState(initial);
  const [error, setError] = useState("");

  const setStatus = async (id: string, status: string) => {
    setError("");
    const res = await fetch("/api/admin/tour-bookings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Failed");
      return;
    }
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, status } : row)));
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-4">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b] sm:text-3xl">
        {uiText(locale, "Tour bookings", "ტურების ჯავშნები", "Брони туров")}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {uiText(locale, "These bookings are separate from car rentals.", "ეს ჯავშნები მანქანის გაქირავებისგან ცალკეა.", "Эти брони отдельно от аренды авто.")}
      </p>
      {error ? <p className="mt-3 text-sm font-semibold text-red-700">{error}</p> : null}
      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
          {uiText(locale, "No tour bookings yet.", "ტურის ჯავშანი ჯერ არ არის.", "Броней туров пока нет.")}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-xs font-extrabold text-violet-900">{row.reference}</p>
                  <h2 className="text-base font-extrabold text-[#0b1f4b]">{row.tourTitle}</h2>
                  <p className="text-sm text-slate-600">{row.locationName}</p>
                </div>
                <p className="text-lg font-extrabold text-[#15803d]">€{row.totalEur}</p>
              </div>
              <p className="mt-2 text-sm text-slate-700">
                {row.tourDate} {row.timeslot ? `· ${row.timeslot}` : ""} · {row.language} · {row.guests}{" "}
                {uiText(locale, "guests", "სტუმარი", "гостей")} · {row.ticketTitle}
              </p>
              <p className="mt-1 text-sm text-slate-700">
                {row.firstName} {row.lastName} · {row.email} · {row.phone}
              </p>
              <p className="mt-1 text-xs font-bold text-slate-500">{row.partnerCode}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {["PENDING", "CONFIRMED", "CANCELLED"].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => void setStatus(row.id, status)}
                    className={`min-h-11 rounded-lg px-3 text-sm font-bold ${row.status === status ? "bg-[#0b1f4b] text-white" : "border border-slate-300"}`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
