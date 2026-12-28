"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import { displayImageUrl } from "@/lib/media/display-image";
import { ADMIN_BASE } from "@/lib/routes";
import type { AdminCarRow } from "@/lib/server/load-admin-cars";
import { isPubliclyVisibleListing } from "@/lib/cars/listing-visibility";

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

function matchesPlate(car: AdminCarRow, q: string) {
  if (!q) return true;
  return normalizeQuery(car.listingCode).includes(q);
}

function matchesPartnerNumber(car: AdminCarRow, q: string) {
  if (!q) return true;
  const hay = [car.partnerCode, car.partnerPhone, car.partnerId]
    .map(normalizeQuery)
    .join(" ");
  return hay.includes(q);
}

/** Shared columns: photo | plate | partner PRT | details | action */
const COL =
  "grid grid-cols-[4.5rem_7rem_8.5rem_minmax(0,1fr)_auto] items-center gap-x-3";

function partnerNumberValue(code: string) {
  const n = Number(code.replace(/\D/g, ""));
  return Number.isFinite(n) && n > 0 ? n : Number.MAX_SAFE_INTEGER;
}

/** Pending listings for this page only, one collapsible block per partner number. */
function groupByPartner(cars: AdminCarRow[]) {
  const groups = new Map<
    string,
    { key: string; code: string; name: string; cars: AdminCarRow[] }
  >();
  for (const car of cars) {
    const key = car.partnerId || car.partnerCode || car.id;
    const group = groups.get(key);
    if (group) {
      group.cars.push(car);
      continue;
    }
    groups.set(key, {
      key,
      code: car.partnerCode || "—",
      name: car.partnerName,
      cars: [car],
    });
  }
  return [...groups.values()].sort((a, b) => {
    const byNumber = partnerNumberValue(a.code) - partnerNumberValue(b.code);
    if (byNumber !== 0) return byNumber;
    return a.code.localeCompare(b.code);
  });
}

function CarListingCard({
  car,
  plateLabel,
  partnerNumberLabel,
  partnerLabel,
  perDay,
  inSearch,
  notInSearch,
  blockerLabel,
  detailsLabel,
  deleteLabel,
  deleting,
  onDelete,
}: {
  car: AdminCarRow;
  plateLabel: string;
  partnerNumberLabel: string;
  partnerLabel: string;
  perDay: string;
  inSearch: string;
  notInSearch: string;
  blockerLabel: (code: AdminCarRow["searchBlockers"][number]) => string;
  detailsLabel: string;
  deleteLabel: string;
  deleting: boolean;
  onDelete: (car: AdminCarRow) => void;
}) {
  return (
    <article
      className={`${COL} rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-sm max-sm:!flex max-sm:!grid-cols-none max-sm:flex-col max-sm:items-stretch max-sm:gap-2 max-sm:px-2.5`}
    >
      <div className="h-12 w-[4.5rem] shrink-0 overflow-hidden rounded bg-slate-100 ring-1 ring-slate-200">
        {car.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={displayImageUrl(car.photoUrl, 128)}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[10px] text-slate-400">—</div>
        )}
      </div>

      <div className="min-w-0 leading-tight">
        <p className="mb-0.5 text-[10px] font-bold uppercase text-slate-400 sm:hidden">{plateLabel}</p>
        <p className="truncate font-mono text-xs font-black tracking-wide text-[#0b1f4b]">{car.listingCode}</p>
      </div>

      <div className="min-w-0 leading-tight">
        <p className="mb-0.5 text-[10px] font-bold uppercase text-slate-400 sm:hidden">{partnerNumberLabel}</p>
        {car.partnerCode && car.partnerDetailId ? (
          <Link
            href={`${ADMIN_BASE}/partners/${encodeURIComponent(car.partnerDetailId)}`}
            title={car.partnerName}
            className="inline-flex min-h-10 items-center truncate font-mono text-xs font-black tracking-wide text-[#1d6fe8] underline-offset-2 hover:underline"
          >
            {car.partnerCode}
          </Link>
        ) : (
          <p className="truncate font-mono text-xs font-black tracking-wide text-[#0b1f4b]">
            {car.partnerCode || "—"}
          </p>
        )}
      </div>

      <div className="min-w-0 leading-tight">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <p className="truncate text-sm font-extrabold text-[#0b1f4b]">
            {car.make} {car.model}
          </p>
          <span
            className={`rounded-full px-1.5 py-px text-[9px] font-extrabold uppercase leading-none ${statusClass(car.status)}`}
          >
            {car.status}
          </span>
        </div>
        <p className="mt-0.5 break-words text-xs font-semibold text-slate-600">
          {car.year} · {car.country} · {car.bodyType}
          <span className="ms-2 font-medium text-slate-400">
            {partnerLabel}: {car.partnerName}
          </span>
        </p>
        <p className="mt-0.5 text-xs font-bold text-sky-700">
          {money(car.dailyRateEur)}
          <span className="ms-1 text-[10px] font-semibold text-slate-500">/ {perDay}</span>
        </p>
        {car.searchBlockers.length ? (
          <p className="mt-0.5 break-words text-[11px] font-bold text-rose-700">
            {notInSearch}: {car.searchBlockers.map((code) => blockerLabel(code)).join(", ")}
          </p>
        ) : (
          <p className="mt-0.5 break-words text-[11px] font-bold text-emerald-700">
            {inSearch}: {car.searchAirports.join(", ")}
          </p>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 justify-self-end">
        <Link
          href={`${ADMIN_BASE}/moderation/listings/${encodeURIComponent(car.id)}`}
          className="inline-flex min-h-10 items-center rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#0b1f4b] hover:bg-slate-50"
        >
          {detailsLabel}
        </Link>
        <button
          type="button"
          disabled={deleting}
          onClick={() => onDelete(car)}
          className="inline-flex min-h-10 items-center rounded-md bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
        >
          {deleting ? "…" : deleteLabel}
        </button>
      </div>
    </article>
  );
}

export function AdminCarsPanel({
  cars,
  dbOffline,
}: {
  cars: AdminCarRow[];
  dbOffline?: boolean;
}) {
  const { locale, dictionary } = useAdminLocale();
  const labels = {
    title: dictionary.pages.cars.title,
    body: dictionary.pages.cars.body,
    empty: uiText(locale, "No cars yet.", "მანქანები ჯერ არ არის.", "Автомобилей пока нет."),
    dbOfflineHint: uiText(
      locale,
      "Database offline — showing local listings.",
      "ბაზა მიუწვდომელია — ნაჩვენებია ლოკალური განცხადებები.",
      "База недоступна — показаны локальные объявления.",
    ),
    details: uiText(locale, "Details", "დეტალები", "Детали"),
    delete: uiText(locale, "Delete", "წაშლა", "Удалить"),
    deleteConfirm: uiText(
      locale,
      "Delete this listing?",
      "ნამდვილად გსურთ ამ განცხადების წაშლა?",
      "Удалить это объявление?",
    ),
    deleteFailed: uiText(
      locale,
      "Could not delete listing.",
      "განცხადების წაშლა ვერ მოხერხდა.",
      "Не удалось удалить объявление.",
    ),
    partner: uiText(locale, "Partner", "პარტნიორი", "Партнёр"),
    perDay: uiText(locale, "day", "დღე", "день"),
    searchPlatePlaceholder: uiText(locale, "License plate…", "სახელმწიფო ნომერი…", "Госномер…"),
    searchPartnerPlaceholder: uiText(
      locale,
      "Partner number (PRT-…)…",
      "პარტნიორის ნომერი (PRT-…)…",
      "Номер партнёра (PRT-…)…",
    ),
    searchButton: uiText(locale, "Search", "ძებნა", "Поиск"),
    searchEmpty: uiText(
      locale,
      "No cars match this search.",
      "ამ ძებნით მანქანა არ მოიძებნა.",
      "По этому запросу автомобилей нет.",
    ),
    inSearch: uiText(locale, "In search", "ჩანს ძებნაში", "В поиске"),
    notInSearch: uiText(locale, "Not in search", "არ ჩანს ძებნაში", "Нет в поиске"),
    blockers: {
      status: uiText(
        locale,
        "not approved / awaiting moderation",
        "არ არის დამტკიცებული / ელოდება მოდერაციას",
        "не одобрено / ждёт модерации",
      ),
      partner: uiText(
        locale,
        "partner rejected or suspended",
        "პარტნიორი უარყოფილია ან შეჩერებულია",
        "партнёр отклонён или приостановлен",
      ),
      noDelivery: uiText(
        locale,
        "no active pickup airport",
        "არ აქვს აქტიური აყვანის აეროპორტი",
        "нет активного аэропорта выдачи",
      ),
    },
    colPlate: uiText(locale, "Plate", "სახ. ნომერი", "Госномер"),
    colPartnerNumber: uiText(locale, "Partner number", "პარტნიორის ნომერი", "Номер партнёра"),
    pendingTab: uiText(locale, "Awaiting moderation", "მოდერაციის მოლოდინში", "Ждут модерации"),
    pendingHint: uiText(
      locale,
      "Listings that are not approved. The status is shown on each car.",
      "განცხადებები, რომლებიც არ არის დამტკიცებული. სტატუსი წერია თითოეულ მანქანაზე.",
      "Объявления, которые не одобрены. Статус указан у каждой машины.",
    ),
    liveTab: uiText(locale, "Active cars", "აქტიური მანქანები", "Активные машины"),
    pendingEmpty: uiText(
      locale,
      "There are no unapproved listings.",
      "დაუმტკიცებელი განცხადება არ არის.",
      "Неодобренных объявлений нет.",
    ),
  };
  const [rows, setRows] = useState(cars);
  const [carsSource, setCarsSource] = useState(cars);
  if (carsSource !== cars) {
    setCarsSource(cars);
    setRows(cars);
  }
  const [plateDraft, setPlateDraft] = useState("");
  const [partnerDraft, setPartnerDraft] = useState("");
  const [plateQuery, setPlateQuery] = useState("");
  const [partnerQuery, setPartnerQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  /** Main list = approved cars; the other tab holds every unapproved listing. */
  const [view, setView] = useState<"live" | "pending">("live");
  const [openPartnerIds, setOpenPartnerIds] = useState<Set<string>>(() => new Set());

  const plateNorm = normalizeQuery(plateQuery);
  const partnerNorm = normalizeQuery(partnerQuery);
  const hasActiveSearch = Boolean(plateNorm || partnerNorm);

  const runSearch = () => {
    setPlateQuery(plateDraft);
    setPartnerQuery(partnerDraft);
  };

  const liveRows = useMemo(() => rows.filter((car) => isPubliclyVisibleListing(car)), [rows]);
  const pendingRows = useMemo(() => rows.filter((car) => !isPubliclyVisibleListing(car)), [rows]);
  const viewRows = view === "live" ? liveRows : pendingRows;

  const filtered = useMemo(
    () =>
      viewRows.filter(
        (car) => matchesPlate(car, plateNorm) && matchesPartnerNumber(car, partnerNorm),
      ),
    [viewRows, plateNorm, partnerNorm],
  );
  const pendingGroups = useMemo(
    () => (view === "pending" ? groupByPartner(filtered) : []),
    [view, filtered],
  );

  const togglePartner = (key: string) => {
    setOpenPartnerIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const removeCar = async (car: AdminCarRow) => {
    const plate = car.listingCode || car.id;
    if (!window.confirm(`${labels.deleteConfirm} (${plate})`)) return;
    setDeletingId(car.id);
    setDeleteError("");
    try {
      const res = await fetch(`/api/cars/${encodeURIComponent(car.id)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : labels.deleteFailed);
      setRows((prev) => prev.filter((row) => row.id !== car.id));
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : labels.deleteFailed);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-3xl font-extrabold text-[#0b1f4b]">{labels.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{labels.body}</p>
      </div>

      {dbOffline ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {labels.dbOfflineHint}
        </p>
      ) : null}

      <form
        className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
      >
        <label className="min-w-0 flex-1 sm:max-w-xs">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {labels.colPlate}
          </span>
          <input
            type="search"
            value={plateDraft}
            onChange={(e) => setPlateDraft(e.target.value)}
            placeholder={labels.searchPlatePlaceholder}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-semibold sm:text-sm text-[#0b1f4b] shadow-sm outline-none ring-sky-400 placeholder:font-medium placeholder:text-slate-400 focus:border-sky-400 focus:ring-2"
          />
        </label>
        <label className="min-w-0 flex-1 sm:max-w-xs">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            {labels.colPartnerNumber}
          </span>
          <input
            type="search"
            value={partnerDraft}
            onChange={(e) => setPartnerDraft(e.target.value)}
            placeholder={labels.searchPartnerPlaceholder}
            autoComplete="off"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-semibold sm:text-sm text-[#0b1f4b] shadow-sm outline-none ring-sky-400 placeholder:font-medium placeholder:text-slate-400 focus:border-sky-400 focus:ring-2"
          />
        </label>
        <button
          type="submit"
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg bg-[#0b1f4b] px-4 py-2 text-sm font-bold text-white hover:bg-[#14306a]"
        >
          {labels.searchButton}
        </button>
        <p className="shrink-0 self-center text-sm font-semibold text-slate-500 sm:ms-auto">
          {filtered.length}
          {hasActiveSearch ? ` / ${viewRows.length}` : ""}{" "}
          {view === "live" ? labels.title.toLowerCase() : labels.pendingTab.toLowerCase()}
        </p>
      </form>

      <div role="tablist" aria-label={labels.title} className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
        <button
          type="button"
          role="tab"
          aria-selected={view === "live"}
          onClick={() => setView("live")}
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-bold shadow-sm transition ${
            view === "live"
              ? "border-emerald-700 bg-emerald-600 text-white"
              : "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
          }`}
        >
          {labels.liveTab}
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-extrabold text-emerald-800">
            {liveRows.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === "pending"}
          onClick={() => setView("pending")}
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-bold shadow-sm transition ${
            view === "pending"
              ? "border-amber-500 bg-amber-400 text-amber-950"
              : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
          }`}
        >
          {labels.pendingTab}
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white">
            {pendingRows.length}
          </span>
        </button>
      </div>

      {view === "pending" ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {labels.pendingHint}
        </p>
      ) : null}

      {deleteError ? (
        <p className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">
          {deleteError}
        </p>
      ) : null}

      <div className="space-y-2 overflow-x-auto">
        {view === "live" ? (
        <div
          className={`hidden sm:grid ${COL} rounded-lg bg-[#0b1f4b] px-3 py-2 text-[11px] font-extrabold uppercase tracking-wide text-white`}
        >
          <span aria-hidden="true" />
          <span>{labels.colPlate}</span>
          <span>{labels.colPartnerNumber}</span>
          <span />
          <span />
        </div>
        ) : null}

        {view === "pending"
          ? pendingGroups.map((group) => {
              const open = hasActiveSearch || openPartnerIds.has(group.key);
              return (
                <section key={group.key} className="overflow-hidden rounded-lg border border-amber-200 bg-white shadow-sm">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => togglePartner(group.key)}
                    className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left hover:bg-amber-50"
                  >
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 text-amber-800 transition ${open ? "rotate-180" : ""}`}
                    />
                    <span className="shrink-0 font-mono text-sm font-black tracking-wide text-[#0b1f4b]">
                      {group.code}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-600">
                      {group.name}
                    </span>
                    <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 px-2 text-xs font-extrabold text-white">
                      {group.cars.length}
                    </span>
                  </button>
                  {open ? (
                    <div className="space-y-2 border-t border-amber-100 bg-slate-50 p-2">
                      {group.cars.map((car) => (
                        <CarListingCard
                          key={car.id}
                          car={car}
                          plateLabel={labels.colPlate}
                          partnerNumberLabel={labels.colPartnerNumber}
                          partnerLabel={labels.partner}
                          perDay={labels.perDay}
                          inSearch={labels.inSearch}
                          notInSearch={labels.notInSearch}
                          blockerLabel={(code) => labels.blockers[code]}
                          detailsLabel={labels.details}
                          deleteLabel={labels.delete}
                          deleting={deletingId === car.id}
                          onDelete={(row) => void removeCar(row)}
                        />
                      ))}
                    </div>
                  ) : null}
                </section>
              );
            })
          : filtered.map((car) => (
              <CarListingCard
                key={car.id}
                car={car}
                plateLabel={labels.colPlate}
                partnerNumberLabel={labels.colPartnerNumber}
                partnerLabel={labels.partner}
                perDay={labels.perDay}
                inSearch={labels.inSearch}
                notInSearch={labels.notInSearch}
                blockerLabel={(code) => labels.blockers[code]}
                detailsLabel={labels.details}
                deleteLabel={labels.delete}
                deleting={deletingId === car.id}
                onDelete={(row) => void removeCar(row)}
              />
            ))}

        {viewRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {view === "pending" ? labels.pendingEmpty : labels.empty}
          </p>
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            {labels.searchEmpty}
          </p>
        ) : null}
      </div>
    </section>
  );
}
