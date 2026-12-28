"use client";

import { useEffect, useMemo, useState } from "react";
import { BookingsTable, type BookingsTableRow } from "@/components/bookings/bookings-table";
import { requestAdminUnreadRefresh } from "@/lib/admin/admin-unread-events";
import { tourBookingsTableCopy } from "@/lib/tours/tour-bookings-table-copy";
import { tourUi } from "@/lib/tours/tour-ui";
import { tourApiError } from "@/lib/tours/tour-api-errors";
import { tourBookingRange, type TourBookingView } from "@/lib/tours/tour-booking-view";
import { BookingAckButton } from "@/components/bookings/booking-ack-button";
import { bookingAckRowClass, bookingPendingLabel } from "@/lib/bookings/booking-acknowledgment";
import { rentalHasEnded } from "@/lib/bookings/table-filters";

type Role = "admin" | "partner";

export function TourBookingsBoard({
  initial,
  role,
  locale,
}: {
  initial: TourBookingView[];
  role: Role;
  locale: string;
}) {
  const tx = (en: string, ka: string, ru: string) => tourUi(locale, en, ka, ru);
  const statusText = (status: string) => {
    if (status === "CONFIRMED") return tx("Confirmed", "დადასტურებული", "Подтверждено");
    if (status === "PENDING") return tx("Pending", "მოლოდინში", "Ожидание");
    if (status === "CANCELLED") return tx("Cancelled", "გაუქმებული", "Отменено");
    if (status === "UNFULFILLED") return tx("Unfulfilled", "არ შესრულდა", "Не состоялось");
    return status;
  };
  const [rows, setRows] = useState(initial);
  const [openId, setOpenId] = useState<string | null>(null);
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const api = role === "admin" ? "/api/admin/tour-bookings" : "/api/partner/tour-bookings";

  useEffect(() => {
    setRows(initial);
  }, [initial]);

  useEffect(() => {
    if (role !== "admin") return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(api, { cache: "no-store" });
        const data = (await res.json().catch(() => ({}))) as { bookings?: TourBookingView[] };
        if (cancelled || !res.ok || !Array.isArray(data.bookings)) return;
        const next = data.bookings;
        const signature = (list: TourBookingView[]) => list.map((row) => `${row.id}:${row.status}`).join("|");
        setRows((prev) => (signature(prev) === signature(next) ? prev : next));
      } catch {
        /* keep the current rows */
      }
    }, 15000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [api, role]);

  const pendingIds = useMemo(() => rows.filter((row) => row.status === "PENDING").map((row) => row.id), [rows]);

  const byId = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows]);
  const open = openId ? byId.get(openId) || null : null;
  const invoice = invoiceId ? byId.get(invoiceId) || null : null;

  const tableRows: BookingsTableRow[] = useMemo(
    () =>
      rows.map((row) => {
        const range = tourBookingRange(row.tourDate, row.timeslot);
        return {
          id: row.id,
          reference: row.reference,
          status: row.status,
          carLabel: row.tourTitle,
          carImageUrl: row.imageUrl || null,
          driverName: `${row.firstName} ${row.lastName}`.trim() || "—",
          driverEmail: row.email,
          pickupAt: range.pickupAt,
          dropoffAt: range.dropoffAt,
          totalPrice: row.totalEur,
          currency: "EUR",
          pendingLabel: row.status === "PENDING" ? bookingPendingLabel(locale) : undefined,
          note:
            row.status === "CANCELLED" && row.cancelReason
              ? `${tx("Reason", "მიზეზი", "Причина")}: ${row.cancelReason}`
              : "",
        };
      }),
    [rows, locale],
  );

  const markRead = async (id: string) => {
    await fetch(`${api}/unread`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    if (role === "admin") requestAdminUnreadRefresh();
    else window.dispatchEvent(new Event("rac-tour-booking-unread"));
  };

  const setStatus = async (id: string, status: string, cancelReason = "") => {
    setBusy(id);
    setError("");
    try {
      const res = await fetch(api, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status, cancelReason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : tx("Failed", "შეცდომა", "Ошибка"));
      setRows((prev) =>
        prev.map((row) => (row.id === id ? { ...row, status, cancelReason: cancelReason.trim() || row.cancelReason } : row)),
      );
      if (role === "partner") await markRead(id);
      if (status === "CANCELLED") {
        setRejectId(null);
        setReason("");
      }
    } catch (err) {
      setError(tourApiError(locale, err instanceof Error ? err.message : "", tx("Failed", "შეცდომა", "Ошибка")));
    } finally {
      setBusy("");
    }
  };

  const view = (id: string) => {
    setOpenId(id);
    // The row stays yellow until the partner confirms; opening only clears the admin's unread count.
    if (role === "admin") void markRead(id);
  };

  return (
    <div className="space-y-3">
      {error ? <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
      <BookingsTable
        rows={tableRows}
        locale={locale}
        copyOverride={tourBookingsTableCopy(locale)}
        currency="EUR"
        showAllPill={false}
        showFiltersButton={false}
        showCheckboxes={false}
        initialFilter="paid"
        periodStatus
        phaseOrder
        attentionRowIds={pendingIds}
        attentionFilter="paid"
        attentionSolid
        fitWidth
        rowClassName={(row) =>
          row.status === "CONFIRMED" && !rentalHasEnded(row.dropoffAt)
            ? bookingAckRowClass("acknowledged")
            : undefined
        }
        onView={(row) => view(row.id)}
        renderRowActions={(row) => {
          const booking = byId.get(row.id);
          if (!booking) return null;
          const working = busy === booking.id;
          const actionBtn =
            "inline-flex min-h-9 shrink-0 items-center rounded-lg px-2 text-[11px] font-bold sm:min-h-10 sm:px-2.5 sm:text-xs";
          return (
            <>
              {role === "partner" && booking.status === "PENDING" ? (
                <BookingAckButton
                  locale={locale}
                  busy={Boolean(busy)}
                  onClick={() => void setStatus(booking.id, "CONFIRMED")}
                />
              ) : null}
              <button
                type="button"
                disabled={working}
                onClick={() => view(booking.id)}
                className={`${actionBtn} bg-[#0b1f4b] text-white hover:bg-[#14306a] disabled:opacity-50`}
              >
                {tx("Details", "დეტალები", "Детали")}
              </button>
              <button
                type="button"
                onClick={() => setInvoiceId(booking.id)}
                className={`${actionBtn} border border-slate-300 bg-white text-[#0b1f4b] hover:bg-slate-50`}
              >
                {tx("Invoice", "ინვოისი", "Инвойс")}
              </button>
              {role === "partner" && booking.status !== "CANCELLED" && booking.status !== "PENDING" ? (
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    setRejectId(booking.id);
                    setReason("");
                    setError("");
                  }}
                  className={`${actionBtn} border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50`}
                >
                  {tx("Reject", "უარყოფა", "Отклонить")}
                </button>
              ) : null}
              {role === "admin" && booking.status !== "UNFULFILLED" && booking.status !== "CANCELLED" ? (
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    const ok = window.confirm(tx("Archive this booking?", "დავარქივოთ ეს ჯავშანი?", "Архивировать эту бронь?"));
                    if (ok) void setStatus(booking.id, "UNFULFILLED");
                  }}
                  className={`${actionBtn} border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50`}
                >
                  {tx("Archive", "არქივდება", "В архив")}
                </button>
              ) : null}
            </>
          );
        }}
      />
      {open ? (
        <TourBookingDialog title={open.reference} onClose={() => setOpenId(null)}>
          <DetailLine label={tx("Tour", "ტური", "Тур")} value={open.tourTitle} />
          <DetailLine label={tx("Place", "ადგილი", "Место")} value={`${open.locationName}${open.timeslot ? ` · ${open.timeslot}` : ""}`} />
          <DetailLine label={tx("Date", "თარიღი", "Дата")} value={open.tourDate} />
          <DetailLine label={tx("Language", "ენა", "Язык")} value={open.language || "—"} />
          <DetailLine label={tx("Tickets", "ბილეთები", "Билеты")} value={`${open.ticketTitle || "—"} · ${open.guests}`} />
          <DetailLine label={tx("Guest", "სტუმარი", "Гость")} value={`${open.firstName} ${open.lastName}`.trim()} />
          <DetailLine label={tx("Email", "ელფოსტა", "Почта")} value={open.email || "—"} />
          <DetailLine label={tx("Phone", "ტელეფონი", "Телефон")} value={open.phone || "—"} />
          {open.travelerNames ? <DetailLine label={tx("Travelers", "მოგზაურები", "Путешественники")} value={open.travelerNames} /> : null}
          {open.specialRequirements ? (
            <DetailLine label={tx("Notes", "შენიშვნა", "Примечание")} value={open.specialRequirements} />
          ) : null}
          {open.cancelReason ? (
            <DetailLine label={tx("Cancellation reason", "გაუქმების მიზეზი", "Причина отмены")} value={open.cancelReason} />
          ) : null}
          <p className={`text-lg font-extrabold ${open.status === "PENDING" ? "text-red-700" : open.status === "CONFIRMED" ? "text-emerald-800" : "text-[#0b1f4b]"}`}>
            €{open.totalEur.toFixed(2)}
          </p>
          <DetailLine label={tx("Paid online", "ონლაინ გადახდილი", "Оплачено онлайн")} value={`€${open.onlineEur.toFixed(2)}`} />
          <DetailLine
            label={tx("Cash to the tour operator at the start", "ტუროპერატორს ტურის დაწყებისას ხელზე", "Туроператору наличными в начале тура")}
            value={`€${open.cashDueEur.toFixed(2)}`}
          />
          {role === "partner" && open.status === "PENDING" ? (
            <BookingAckButton
              locale={locale}
              wide
              busy={Boolean(busy)}
              onClick={() => void setStatus(open.id, "CONFIRMED")}
            />
          ) : (
            <p className="text-sm font-bold text-slate-600">{statusText(open.status)}</p>
          )}
        </TourBookingDialog>
      ) : null}
      {rejectId ? (
        <TourBookingDialog title={tx("Reject booking", "ჯავშნის უარყოფა", "Отклонить бронь")} onClose={() => setRejectId(null)}>
          <label className="block text-sm font-bold text-[#0b1f4b]">
            {tx("Cancellation reason", "გაუქმების მიზეზი", "Причина отмены")}
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              className="mt-1 w-full min-h-24 rounded-md border border-slate-300 px-3 py-2 text-base text-slate-900 outline-none focus:border-rose-400"
              placeholder={tx("Write why this booking is rejected", "ჩაწერეთ რატომ უქმდება ჯავშანი", "Напишите, почему бронь отклоняется")}
            />
          </label>
          <button
            type="button"
            disabled={Boolean(busy) || !reason.trim()}
            onClick={() => void setStatus(rejectId, "CANCELLED", reason)}
            className="inline-flex min-h-11 items-center rounded-lg bg-rose-700 px-4 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50"
          >
            {tx("Reject", "უარყოფა", "Отклонить")}
          </button>
        </TourBookingDialog>
      ) : null}
      {invoice ? (
        <TourBookingDialog title={tx("Invoice", "ინვოისი", "Инвойс")} onClose={() => setInvoiceId(null)}>
          <p className="font-mono text-sm font-extrabold text-violet-900">{invoice.reference}</p>
          <DetailLine label={tx("Tour", "ტური", "Тур")} value={invoice.tourTitle} />
          <DetailLine label={tx("Date", "თარიღი", "Дата")} value={`${invoice.tourDate}${invoice.timeslot ? ` · ${invoice.timeslot}` : ""}`} />
          <DetailLine label={tx("Guest", "სტუმარი", "Гость")} value={`${invoice.firstName} ${invoice.lastName}`.trim()} />
          <DetailLine label={tx("Tickets", "ბილეთები", "Билеты")} value={invoice.ticketTitle || "—"} />
          <p className="text-xl font-extrabold text-[#0b1f4b]">€{invoice.totalEur.toFixed(2)}</p>
          <DetailLine label={tx("Paid online", "ონლაინ გადახდილი", "Оплачено онлайн")} value={`€${invoice.onlineEur.toFixed(2)}`} />
          <DetailLine
            label={tx("Cash to the tour operator at the start", "ტუროპერატორს ტურის დაწყებისას ხელზე", "Туроператору наличными в начале тура")}
            value={`€${invoice.cashDueEur.toFixed(2)}`}
          />
        </TourBookingDialog>
      ) : null}
    </div>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="text-sm text-slate-700">
      <span className="font-bold text-[#0b1f4b]">{label}: </span>
      {value}
    </p>
  );
}

function TourBookingDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#0b1f4b]">{title}</h2>
          <button type="button" onClick={onClose} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-100">
            ×
          </button>
        </div>
        <div className="space-y-2">{children}</div>
      </div>
    </div>
  );
}
