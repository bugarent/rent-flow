"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Lock, MinusCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import type { ExtraServicePricing } from "@/lib/extras/pricing";
import { RacInlineLoader } from "@/components/layout/route-loading-spinner";
import {
  capPartnerMaxPeriod,
  clampPartnerDailyPrice,
  isMandatoryFreeExtra,
  isPeriodForcedFreeExtra,
  optionalPeriodMoney,
} from "@/lib/extras/pricing";
import { isCrossBorderExtra } from "@/lib/extras/cross-border";
import { compareListingServices, isListingInsuranceService } from "@/lib/extras/checkout-slot";
import {
  partnerServiceAlwaysAdded,
  partnerStatusLocked,
} from "@/lib/extras/partner-service-choice";
import { usePartnerLocale } from "@/components/providers/partner-locale-context";
import { usePartnerMoney } from "@/components/providers/partner-money-context";
import { PartnerEurMoneyInput } from "@/components/partner/partner-eur-money-input";
import { partnerCurrencySymbol } from "@/lib/partners/pricing-currency";
import { localizedExtraCopy } from "@/lib/extras/localized-copy";
import { equipmentPanelCopy } from "@/components/partner/extras/equipment-panel-copy";
import { ServicePicker } from "@/components/partner/extras/service-picker";
import {
  PartnerExtraCarPicker,
  type PartnerExtraCarOption,
} from "@/components/partner/partner-extra-car-picker";
import { ResponsiveDataList } from "@/components/ui/responsive-data-list";
import { cn, formatAmountNumber } from "@/lib/utils";

type OfferMode = "on" | "forbidden" | "off";

type RowState = {
  service: ExtraServicePricing;
  /** On the partner's own list. Services not added wait in the "add" list. */
  added: boolean;
  mode: OfferMode;
  priceEur: string;
  /** Minimum total when the customer selects the service. Empty = no floor. */
  minPeriodEur: string;
  /** Maximum total for the rental. Empty = no ceiling. */
  maxPeriodEur: string;
  /** Admin daily floor. Null = 0. */
  adminMinDaily: number | null;
  /** Admin daily ceiling. Null = partner daily price is not capped. */
  adminMaxDaily: number | null;
  carIds: string[];
};

/** Services a partner created themselves (slug `p-…`); only these can be deleted by the partner. */
function isPartnerOwnService(service: { slug?: string | null }) {
  return String(service.slug || "").startsWith("p-");
}

function clampDailyInput(value: string, min: number | null, max: number | null) {
  const n = Number(value);
  const price = clampPartnerDailyPrice(min, max, Number.isFinite(n) ? n : (min ?? 0));
  const cappedHigh = Number.isFinite(n) && max != null && n > max + 0.0001;
  const cappedLow = Number.isFinite(n) && n + 0.0001 < (min ?? 0);
  return { value: String(price), capped: cappedHigh || cappedLow, max, min };
}

function clampPeriodInput(value: string, adminMax: number | null) {
  if (value.trim() === "") return { value: "", capped: false, max: adminMax };
  const parsed = optionalPeriodMoney(value);
  if (parsed == null) return { value, capped: false, max: adminMax };
  const { maxPeriodEur, capped } = capPartnerMaxPeriod(adminMax, parsed);
  return {
    value: maxPeriodEur == null ? "" : String(maxPeriodEur),
    capped,
    max: adminMax,
  };
}

function periodsConflict(min: string, max: string) {
  const minN = optionalPeriodMoney(min);
  const maxN = optionalPeriodMoney(max);
  return minN != null && maxN != null && minN > maxN;
}

function modeFromFlags(enabled: boolean, forbidden: boolean, mandatory: boolean): OfferMode {
  if (mandatory) return "on";
  if (forbidden) return "forbidden";
  if (enabled) return "on";
  return "off";
}


function OfferModeButtons({
  active,
  onPick,
  labels,
  layout,
  disabled = false,
  disabledTitle,
}: {
  active: OfferMode;
  onPick: (mode: OfferMode) => void;
  labels: { on: string; forbidden: string; off: string };
  layout: "grid" | "inline";
  disabled?: boolean;
  disabledTitle?: string;
}) {
  return (
    <div className={layout === "grid" ? "grid grid-cols-3 gap-1" : "flex flex-nowrap justify-end gap-1"}>
      {(
        [
          ["on", labels.on, "green"],
          ["forbidden", labels.forbidden, "red"],
          ["off", labels.off, "slate"],
        ] as const
      ).map(([mode, label, tone]) => (
        <button
          key={mode}
          type="button"
          disabled={disabled}
          title={disabled ? disabledTitle : undefined}
          onClick={() => onPick(mode)}
          className={cn(
            "inline-flex items-center justify-center rounded-md border font-bold leading-tight disabled:cursor-not-allowed",
            disabled && active !== mode && "opacity-40",
            layout === "grid" ? "min-h-10 px-1 text-[11px]" : "h-8 whitespace-nowrap px-1.5 text-[11px]",
            tone === "green" &&
              (active === mode
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-emerald-200 bg-white text-emerald-800"),
            tone === "red" &&
              (active === mode
                ? "border-red-600 bg-red-600 text-white"
                : "border-red-200 bg-white text-red-700"),
            tone === "slate" &&
              (active === mode
                ? "border-slate-600 bg-slate-600 text-white"
                : "border-slate-200 bg-white text-slate-600"),
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function carSummary(
  carIds: string[],
  cars: PartnerExtraCarOption[],
  carsCountLabel: string,
) {
  if (!cars.length) return "—";
  const selected = cars.filter((c) => carIds.includes(c.id));
  if (!selected.length) return carsCountLabel.replace("{n}", "0");
  const names = selected
    .slice(0, 4)
    .map((c) => c.title?.trim() || `${c.make} ${c.model}`.trim() || c.id);
  const more = selected.length > 4 ? "…" : "";
  return `${carsCountLabel.replace("{n}", String(selected.length))}: ${names.join(", ")}${more}`;
}

export function PartnerEquipmentServicePanel({
  catalog,
}: {
  catalog: ExtraServicePricing[];
}) {
  const { locale } = usePartnerLocale();
  const { fromEur, priceFromEur, pricingCurrency } = usePartnerMoney();
  const symbol = partnerCurrencySymbol(pricingCurrency);
  const showMoney = (eur: number) => `${symbol}${formatAmountNumber(priceFromEur(eur))}`;
  const fillMoney = (template: string, values: Record<string, number>) => {
    let text = template.replaceAll("€", symbol);
    for (const [key, amount] of Object.entries(values)) {
      text = text.replaceAll(`{${key}}`, formatAmountNumber(fromEur(amount)));
    }
    return text;
  };
  const t = useMemo(() => equipmentPanelCopy(locale), [locale]);

  const [cars, setCars] = useState<PartnerExtraCarOption[]>([]);
  const [rows, setRows] = useState<RowState[]>(() =>
    catalog
      .filter((s) => s.isActive !== false)
      .sort(compareListingServices)
      .map((service) => {
        const locked = partnerStatusLocked(service);
        const added = partnerServiceAlwaysAdded(service);
        return {
          service,
          added,
          mode: locked || added ? ("on" as const) : ("off" as const),
          priceEur: locked
            ? String(clampPartnerDailyPrice(service.minPriceEur, service.maxPriceEur, 0))
            : String(
                clampPartnerDailyPrice(
                  service.minPriceEur,
                  service.maxPriceEur,
                  service.defaultPriceEur ?? service.minPriceEur ?? 0,
                ),
              ),
          minPeriodEur: "",
          maxPeriodEur: "",
          adminMinDaily: service.minPriceEur,
          adminMaxDaily: service.maxPriceEur,
          carIds: [] as string[],
        };
      }),
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [savedNeedsApproval, setSavedNeedsApproval] = useState(false);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openServiceId, setOpenServiceId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPrice, setDraftPrice] = useState("0");
  const [draftMin, setDraftMin] = useState("");
  const [draftMax, setDraftMax] = useState("");
  const [draftMode, setDraftMode] = useState<OfferMode>("on");
  const [draftCarIds, setDraftCarIds] = useState<string[]>([]);
  const [priceCapNotice, setPriceCapNotice] = useState("");

  useEffect(() => {
    if (!priceCapNotice) return;
    const t = window.setTimeout(() => setPriceCapNotice(""), 4000);
    return () => window.clearTimeout(t);
  }, [priceCapNotice]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/partners/extras-prefs");
        const data = await res.json();
        if (!res.ok || cancelled) return;
        const fleet = Array.isArray(data.cars) ? (data.cars as PartnerExtraCarOption[]) : [];
        setCars(fleet);
        const allIds = fleet.map((c) => c.id);
        setDraftCarIds(allIds);
        if (Array.isArray(data.items)) {
          setRows(
            data.items.map(
              (item: {
                service: ExtraServicePricing;
                added?: boolean;
                enabled: boolean;
                forbidden?: boolean;
                priceEur: number;
                maxPriceEur: number | null;
                minPeriodEur?: number | null;
                maxPeriodEur?: number | null;
                carIds?: string[];
              }) => {
                const locked = partnerStatusLocked(item.service);
                const mandatoryFree = isMandatoryFreeExtra(item.service);
                const mode = modeFromFlags(
                  Boolean(item.enabled),
                  Boolean(item.forbidden),
                  locked,
                );
                const periodFree = isPeriodForcedFreeExtra(item.service);
                const periodCap = capPartnerMaxPeriod(item.service.maxPeriodEur, item.maxPeriodEur);
                const adminPeriod = optionalPeriodMoney(item.service.maxPeriodEur);
                const ceiling = periodCap.maxPeriodEur ?? adminPeriod;
                const minPeriod = optionalPeriodMoney(item.minPeriodEur);
                const minShown =
                  periodFree
                    ? null
                    : minPeriod != null && ceiling != null && minPeriod > ceiling
                      ? ceiling
                      : minPeriod;
                const dailyMax = item.maxPriceEur ?? item.service.maxPriceEur ?? null;
                const priceEur = String(
                  periodFree || mandatoryFree
                    ? 0
                    : clampPartnerDailyPrice(item.service.minPriceEur, dailyMax, item.priceEur ?? 0),
                );
                const dailyZero = Number(priceEur) <= 0 || periodFree || mandatoryFree;
                return {
                  service: item.service,
                  added: item.added !== false,
                  mode,
                  priceEur,
                  // Daily 0 → period windows inactive (shown as —); keep values only when daily > 0.
                  minPeriodEur:
                    dailyZero || minShown == null || minShown <= 0 ? "" : String(minShown),
                  maxPeriodEur:
                    dailyZero || periodFree
                      ? ""
                      : periodCap.maxPeriodEur != null && periodCap.maxPeriodEur > 0
                        ? String(periodCap.maxPeriodEur)
                        : "",
                  adminMinDaily: item.service.minPriceEur,
                  adminMaxDaily: dailyMax,
                  // On + empty/missing → every car checked (matches API backfill).
                  carIds:
                    Array.isArray(item.carIds) && item.carIds.length
                      ? item.carIds.map(String)
                      : allIds,
                };
              },
            ),
          );
        }
      } catch {
        /* keep SSR defaults */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const editingRow = editingId ? rows.find((r) => r.service.id === editingId) : null;
  const rowsRef = useRef(rows);
  const saveChainRef = useRef(Promise.resolve());
  const saveTimerRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    rowsRef.current = rows;
  });
  useEffect(() => {
    return () => {
      if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const buildPrefsPayload = (override?: { id: string; patch: Partial<RowState> }) => {
    return rowsRef.current.map((row) => {
      const merged =
        override && row.service.id === override.id ? { ...row, ...override.patch } : row;
      return {
        extraServiceId: merged.service.id,
        added: merged.added,
        enabled: merged.added && (merged.mode === "on" || merged.mode === "forbidden"),
        forbidden: merged.added && merged.mode === "forbidden",
        priceEur:
          merged.mode === "forbidden" || merged.mode === "off"
            ? 0
            : isPeriodForcedFreeExtra(merged.service)
              ? 0
              : clampPartnerDailyPrice(
                  merged.adminMinDaily,
                  merged.adminMaxDaily,
                  Number(merged.priceEur),
                ),
        minPeriodEur:
          merged.mode === "forbidden" ||
          merged.mode === "off" ||
          isPeriodForcedFreeExtra(merged.service) ||
          Number(merged.priceEur) <= 0
            ? null
            : (() => {
                const cappedMax = capPartnerMaxPeriod(
                  merged.service.maxPeriodEur,
                  optionalPeriodMoney(merged.maxPeriodEur),
                ).maxPeriodEur;
                const ceiling = cappedMax ?? optionalPeriodMoney(merged.service.maxPeriodEur);
                const minPeriod = optionalPeriodMoney(merged.minPeriodEur);
                if (minPeriod != null && ceiling != null && minPeriod > ceiling) return ceiling;
                return minPeriod;
              })(),
        maxPeriodEur:
          merged.mode === "forbidden" ||
          merged.mode === "off" ||
          isPeriodForcedFreeExtra(merged.service) ||
          Number(merged.priceEur) <= 0
            ? null
            : capPartnerMaxPeriod(merged.service.maxPeriodEur, optionalPeriodMoney(merged.maxPeriodEur))
                .maxPeriodEur,
        carIds: merged.carIds,
      };
    });
  };

  const setRow = (id: string, patch: Partial<RowState>) => {
    setRows((prev) => prev.map((row) => (row.service.id === id ? { ...row, ...patch } : row)));
  };

  const persistCurrentRows = () => {
    const run = saveChainRef.current.then(async () => {
      setSaving(true);
      setError("");
      setSavedFlash(false);
      setSavedNeedsApproval(false);
      try {
        const res = await fetch("/api/partners/extras-prefs", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prefs: buildPrefsPayload() }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Save failed");
        const needsApproval = Number(data.listingsRemoderated) > 0;
        setSavedNeedsApproval(needsApproval);
        setSavedFlash(true);
        window.setTimeout(() => {
          setSavedFlash(false);
          setSavedNeedsApproval(false);
        }, needsApproval ? 5000 : 2000);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Save failed");
      } finally {
        setSaving(false);
      }
    });
    saveChainRef.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  /** Coalesce rapid On/Off / Add clicks into one PUT. */
  const schedulePersist = () => {
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    setSaving(true);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistCurrentRows();
    }, 350);
  };

  const flushPersist = async () => {
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    await persistCurrentRows();
  };

  const applyOfferMode = (row: RowState, mode: OfferMode) => {
    if (row.mode === mode) return;
    if (mode === "on" && periodsConflict(row.minPeriodEur, row.maxPeriodEur)) {
      setError(t.boundsError);
      return;
    }
    const allCarIds = cars.map((car) => car.id);
    const patch: Partial<RowState> = {
      mode,
      priceEur: mode === "forbidden" ? "0" : row.priceEur,
      ...(mode === "forbidden" ? { minPeriodEur: "", maxPeriodEur: "" } : {}),
      // On → every car ad starts checked; partner may uncheck afterward.
      // Off/Forbidden with [] used to hit nobody — fill the fleet so listings update.
      carIds: mode === "on" || row.carIds.length === 0 ? allCarIds : row.carIds,
    };
    const next = rowsRef.current.map((item) =>
      item.service.id === row.service.id ? { ...item, ...patch } : item,
    );
    rowsRef.current = next;
    setRows(next);
    schedulePersist();
  };

  const setAddedState = (row: RowState, added: boolean) => {
    const patch: Partial<RowState> = added
      ? {
          added: true,
          mode: "on",
          // Same as clicking On: start with every car selected.
          carIds: cars.map((car) => car.id),
        }
      : { added: false, mode: "off" };
    const next = rowsRef.current.map((item) =>
      item.service.id === row.service.id ? { ...item, ...patch } : item,
    );
    rowsRef.current = next;
    setRows(next);
    schedulePersist();
  };

  const addToList = (row: RowState) => setAddedState(row, true);

  const removeFromList = (row: RowState) => {
    if (partnerServiceAlwaysAdded(row.service)) return;
    if (!window.confirm(t.removeConfirm)) return;
    if (openServiceId === row.service.id) setOpenServiceId(null);
    setAddedState(row, false);
  };

  const saveAll = async () => {
    if (rowsRef.current.some((row) => row.mode === "on" && periodsConflict(row.minPeriodEur, row.maxPeriodEur))) {
      setError(t.boundsError);
      return;
    }
    await flushPersist();
  };

  const startCreate = () => {
    setCreating(true);
    setEditingId(null);
    setDraftName("");
    setDraftDescription("");
    setDraftPrice("0");
    setDraftMin("");
    setDraftMax("");
    setDraftMode("on");
    setDraftCarIds(cars.map((c) => c.id));
    setError("");
  };

  const cancelEdit = () => {
    setCreating(false);
    setEditingId(null);
    setError("");
  };

  const saveCreate = async () => {
    const name = draftName.trim();
    if (name.length < 2) {
      setError(t.nameRequired);
      return;
    }
    if (periodsConflict(draftMin, draftMax)) {
      setError(t.boundsError);
      return;
    }
    if (!draftCarIds.length && cars.length > 0) {
      setError(t.carsRequired);
      return;
    }
    setAdding(true);
    setError("");
    try {
      const price = Number(draftPrice);
      const res = await fetch("/api/partners/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: draftDescription.trim(),
          priceEur: Number.isFinite(price) && price >= 0 ? price : 0,
          minPeriodEur: optionalPeriodMoney(draftMin),
          maxPeriodEur: optionalPeriodMoney(draftMax),
          mode: draftMode === "forbidden" ? "forbidden" : "on",
          carIds: draftCarIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");
      const service = data.service as ExtraServicePricing;
      const mode = (data.mode === "forbidden" ? "forbidden" : "on") as OfferMode;
      const carIds = Array.isArray(data.carIds) && data.carIds.length ? data.carIds : draftCarIds;
      setRows((prev) => [
        ...prev,
        {
          service,
          added: true,
          mode,
          priceEur: mode === "forbidden" ? "0" : String(service.defaultPriceEur ?? 0),
          minPeriodEur: draftMin,
          maxPeriodEur: draftMax,
          adminMinDaily: service.minPriceEur,
          adminMaxDaily: service.maxPriceEur,
          carIds,
        },
      ]);
      setCreating(false);
      setPickerOpen(false);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setAdding(false);
    }
  };

  const saveEditAndBack = async () => {
    if (!editingId) return;
    setSaving(true);
    setError("");
    setSavedFlash(false);
    try {
      const latest = rowsRef.current.find((r) => r.service.id === editingId);
      if (!latest) throw new Error("Service not found");
      if (latest.mode === "on" && periodsConflict(latest.minPeriodEur, latest.maxPeriodEur)) {
        setError(t.boundsError);
        setSaving(false);
        return;
      }
      const prefs = buildPrefsPayload({
        id: latest.service.id,
        patch: {
          mode: latest.mode,
          priceEur: latest.priceEur,
          minPeriodEur: latest.minPeriodEur,
          maxPeriodEur: latest.maxPeriodEur,
          carIds: [...latest.carIds],
        },
      });
      const res = await fetch("/api/partners/extras-prefs", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefs }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      // Re-sync from server so UI matches persisted carIds after refresh.
      if (Array.isArray(data.prefs)) {
        const byId = new Map(
          (data.prefs as Array<{ extraServiceId: string; carIds?: string[] }>).map((p) => [
            p.extraServiceId,
            p,
          ]),
        );
        setRows((prev) =>
          prev.map((row) => {
            const saved = byId.get(row.service.id);
            if (!saved || !Array.isArray(saved.carIds)) return row;
            return { ...row, carIds: saved.carIds.map(String) };
          }),
        );
      }
      setEditingId(null);
      setSavedFlash(true);
      window.setTimeout(() => setSavedFlash(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const removeOwnService = async (row: RowState) => {
    if (!window.confirm(t.deleteConfirm)) return;
    setDeletingId(row.service.id);
    setError("");
    try {
      const res = await fetch(`/api/partners/extras?id=${encodeURIComponent(row.service.id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : t.deleteFailed);
      setRows((prev) => prev.filter((r) => r.service.id !== row.service.id));
      if (editingId === row.service.id) setEditingId(null);
      if (openServiceId === row.service.id) setOpenServiceId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.deleteFailed);
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#eef2f7]">
        <div className="bg-[#3d2a6d] px-4 py-4 text-white">
          <div className="mx-auto max-w-6xl">
            <h1 className="text-lg font-extrabold sm:text-xl">{t.breadcrumb}</h1>
          </div>
        </div>
        <main className="mx-auto max-w-6xl">
          <RacInlineLoader className="min-h-[60dvh]" />
        </main>
      </div>
    );
  }

  /* —— Create / Edit detail view —— */
  if (creating || editingRow) {
    const title = creating ? t.createNew.replace("+ ", "") : localizedExtraCopy(locale, editingRow!.service.name, editingRow!.service.nameI18n);
    const statusLocked = editingRow ? partnerStatusLocked(editingRow.service) : false;
    const mandatoryFree = editingRow ? isMandatoryFreeExtra(editingRow.service) : false;
    const periodFree = editingRow ? isPeriodForcedFreeExtra(editingRow.service) : false;
    const maxCap = editingRow?.adminMaxDaily ?? null;
    const adminPeriodMax = periodFree
      ? 0
      : optionalPeriodMoney(editingRow?.service.maxPeriodEur);
    // Daily lock (admin max daily ≤ 0) must NOT clear or disable min/max period windows.
    const dailyLocked = mandatoryFree || periodFree || (maxCap != null && maxCap <= 0);
    const priceValue = creating ? draftPrice : editingRow!.priceEur;
    const dailyIsZero = dailyLocked || Number(priceValue) <= 0;
    // When daily is 0, min/max are inactive (table shows —).
    const periodLocked = mandatoryFree || periodFree || dailyIsZero;
    const minValue = periodLocked ? "" : creating ? draftMin : editingRow!.minPeriodEur;
    const maxValue = periodLocked ? "" : creating ? draftMax : editingRow!.maxPeriodEur;
    const modeValue = creating ? draftMode : editingRow!.mode;
    const carIdsValue = creating ? draftCarIds : editingRow!.carIds;

    return (
      <div className="flex min-h-screen flex-col bg-[#eef2f7]">
        <div className="bg-[#3d2a6d] px-4 py-4 text-white">
          <div className="mx-auto max-w-6xl">
            <p className="text-[11px] font-medium text-white/75">
              {t.breadcrumb} <span className="opacity-60">›</span> {title}
            </p>
            <h1 className="mt-1 text-lg font-extrabold sm:text-xl">{title}</h1>
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {error ? <p className="mb-3 text-sm font-medium text-red-600">{error}</p> : null}
          {priceCapNotice ? (
            <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">
              {priceCapNotice}
            </p>
          ) : null}
          {mandatoryFree && !creating ? (
            <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
              {t.mandatoryFree}
            </p>
          ) : statusLocked && !mandatoryFree && !creating ? (
            <p className="mb-3 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-900">
              {t.mandatoryPricedHint}
            </p>
          ) : periodFree && !creating ? (
            <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
              {t.periodFreeHint.replaceAll("€", symbol)}
            </p>
          ) : dailyLocked && !creating ? (
            <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900">
              {t.freeLocked}
            </p>
          ) : null}

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="grid gap-0 lg:grid-cols-2">
              <section className="border-b border-slate-100 p-5 lg:border-b-0 lg:border-r">
                <h2 className="text-base font-extrabold text-[#0b1f4b]">{t.settings}</h2>

                {creating ? (
                  <div className="mt-4 space-y-3">
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-500">{t.name}</span>
                      <input
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm font-semibold text-[#0b1f4b]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-semibold text-slate-500">
                        {t.description}
                      </span>
                      <textarea
                        value={draftDescription}
                        onChange={(e) => setDraftDescription(e.target.value)}
                        rows={2}
                        className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-700"
                      />
                    </label>
                  </div>
                ) : null}

                <div className="mt-4 space-y-3">
                  <label className="relative block">
                    <span className="mb-1 block text-xs font-semibold text-slate-500">{t.colPrice}</span>
                    <PartnerEurMoneyInput
                        eurValue={dailyLocked ? "0" : priceValue}
                        disabled={dailyLocked || modeValue !== "on"}
                        className="w-full rounded-md border border-slate-200 py-2.5 pr-9 font-bold text-[#0b1f4b] disabled:bg-slate-50 disabled:opacity-60"
                        onEurChange={(eur) => {
                          const result = clampDailyInput(
                            eur,
                            editingRow?.adminMinDaily ?? null,
                            editingRow?.adminMaxDaily ?? null,
                          );
                          if (result.capped && result.max != null) {
                            setPriceCapNotice(
                              fillMoney(t.dailyRangeNotice, {
                                min: result.min ?? 0,
                                max: result.max,
                              }),
                            );
                          }
                          const dailyZero = Number(result.value) <= 0;
                          if (creating) {
                            setDraftPrice(result.value);
                            if (dailyZero) {
                              setDraftMin("");
                              setDraftMax("");
                            }
                          } else {
                            setRow(editingRow!.service.id, {
                              priceEur: result.value,
                              ...(dailyZero ? { minPeriodEur: "", maxPeriodEur: "" } : {}),
                            });
                          }
                        }}
                        trailing={
                      !dailyLocked && modeValue === "on" ? (
                        <button
                          type="button"
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          onClick={() => {
                            const floor = String(
                              clampPartnerDailyPrice(
                                editingRow?.adminMinDaily,
                                editingRow?.adminMaxDaily,
                                editingRow?.adminMinDaily ?? 0,
                              ),
                            );
                            const dailyZero = Number(floor) <= 0;
                            if (creating) {
                              setDraftPrice(floor);
                              if (dailyZero) {
                                setDraftMin("");
                                setDraftMax("");
                              }
                            } else {
                              setRow(editingRow!.service.id, {
                                priceEur: floor,
                                ...(dailyZero ? { minPeriodEur: "", maxPeriodEur: "" } : {}),
                              });
                            }
                          }}
                          aria-label={t.free}
                        >
                          <X className="h-4 w-4" />
                        </button>
                      ) : null}
                    />
                    <p className="mt-1.5 text-[11px] text-slate-500">{t.dailyHint}</p>
                    {maxCap != null && maxCap > 0 ? (
                      <p className="mt-1 text-[11px] font-semibold text-amber-800">
                        {fillMoney(t.dailyRangeNotice, {
                          min: editingRow?.adminMinDaily ?? 0,
                          max: maxCap,
                        })}
                      </p>
                    ) : maxCap != null && maxCap <= 0 ? (
                      <p className="mt-1 text-[11px] font-semibold text-emerald-800">{t.freeLocked}</p>
                    ) : Number(priceValue) <= 0 && modeValue === "on" && !dailyLocked ? (
                      <p className="mt-1 text-[11px] font-semibold text-slate-600">{t.dailyZeroHint.replaceAll("€", symbol)}</p>
                    ) : null}
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-500">{t.colMin}</span>
                    <PartnerEurMoneyInput
                      eurValue={periodLocked ? "" : minValue}
                      disabled={periodLocked || modeValue !== "on"}
                      placeholder="—"
                      className="w-full rounded-md border border-slate-200 py-2.5 pr-3 font-bold text-[#0b1f4b] disabled:bg-slate-50 disabled:opacity-60"
                      onEurChange={(eur) => {
                        const result = clampPeriodInput(eur, creating ? null : adminPeriodMax);
                        if (result.capped && result.max != null) {
                          setPriceCapNotice(fillMoney(t.maxPeriodCapNotice, { n: result.max }));
                        }
                        if (creating) setDraftMin(result.value);
                        else setRow(editingRow!.service.id, { minPeriodEur: result.value });
                      }}
                    />
                    <p className="mt-1.5 text-[11px] text-slate-500">{t.minHint}</p>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-500">{t.colMax}</span>
                    <PartnerEurMoneyInput
                      eurValue={periodLocked ? "" : maxValue}
                      disabled={periodLocked || modeValue !== "on"}
                      placeholder="—"
                      className="w-full rounded-md border border-slate-200 py-2.5 pr-3 font-bold text-[#0b1f4b] disabled:bg-slate-50 disabled:opacity-60"
                      onEurChange={(eur) => {
                        const result = clampPeriodInput(eur, creating ? null : adminPeriodMax);
                        if (result.capped && result.max != null) {
                          setPriceCapNotice(fillMoney(t.maxPeriodCapNotice, { n: result.max }));
                        }
                        if (creating) setDraftMax(result.value);
                        else setRow(editingRow!.service.id, { maxPeriodEur: result.value });
                      }}
                    />
                    <p className="mt-1.5 text-[11px] text-slate-500">{t.maxHint}</p>
                    {adminPeriodMax != null && adminPeriodMax > 0 ? (
                      <p className="mt-1 text-[11px] font-semibold text-amber-800">
                        {fillMoney(t.maxPeriodCapNotice, { n: adminPeriodMax })}
                      </p>
                    ) : null}
                  </label>

                  <div>
                      <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-slate-500">
                        {t.status}
                        {statusLocked ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            <Lock className="h-3 w-3" />
                            {t.mandatoryBadge}
                          </span>
                        ) : null}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ["on", t.on, "green"],
                            ["forbidden", t.forbidden, "red"],
                            ["off", t.off, "slate"],
                          ] as const
                        ).map(([mode, label, tone]) => (
                          <button
                            key={mode}
                            type="button"
                            disabled={statusLocked}
                            title={statusLocked ? t.mandatoryLockedTitle : undefined}
                            onClick={() => {
                              if (creating) {
                                setDraftMode(mode);
                                if (mode === "on") {
                                  setDraftCarIds(cars.map((c) => c.id));
                                }
                                if (mode === "forbidden") {
                                  setDraftPrice("0");
                                  setDraftMin("");
                                  setDraftMax("");
                                }
                              } else if (editingRow) {
                                applyOfferMode(editingRow, mode);
                              }
                            }}
                            className={cn(
                              "min-h-10 rounded-md border px-2.5 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed",
                              statusLocked && modeValue !== mode && "opacity-40",
                              tone === "green" &&
                                (modeValue === mode
                                  ? "border-[#28a745] bg-[#28a745] text-white"
                                  : "border-emerald-200 bg-white text-emerald-700"),
                              tone === "red" &&
                                (modeValue === mode
                                  ? "border-red-500 bg-red-600 text-white"
                                  : "border-red-200 bg-white text-red-600"),
                              tone === "slate" &&
                                (modeValue === mode
                                  ? "border-slate-600 bg-slate-600 text-white"
                                  : "border-slate-200 bg-white text-slate-600"),
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                  </div>

                  {editingRow && isCrossBorderExtra(editingRow.service) && modeValue === "on" ? (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-emerald-700">
                      <input
                        type="checkbox"
                        checked={Number(priceValue) <= 0}
                        onChange={(e) =>
                          setRow(editingRow.service.id, {
                            priceEur: e.target.checked ? "0" : "1",
                            ...(e.target.checked ? { minPeriodEur: "", maxPeriodEur: "" } : {}),
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      {t.free}
                    </label>
                  ) : null}
                </div>
              </section>

              <section className="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#0b1f4b]">{t.cars}</h2>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      className="text-[#1d6fe8] hover:underline"
                      onClick={() => {
                        const ids = cars.map((c) => c.id);
                        if (creating) setDraftCarIds(ids);
                        else setRow(editingRow!.service.id, { carIds: ids });
                      }}
                    >
                      {t.selectAll}
                    </button>
                    <button
                      type="button"
                      className="text-slate-500 hover:underline"
                      onClick={() => {
                        if (creating) setDraftCarIds([]);
                        else setRow(editingRow!.service.id, { carIds: [] });
                      }}
                    >
                      {t.reset}
                    </button>
                  </div>
                </div>
                <PartnerExtraCarPicker
                  cars={cars}
                  selectedIds={carIdsValue}
                  onChange={(ids) => {
                    if (creating) setDraftCarIds(ids);
                    else setRow(editingRow!.service.id, { carIds: ids });
                  }}
                  locale={locale}
                  disabled={statusLocked || modeValue === "off"}
                />
              </section>
            </div>
          </div>
        </main>

        <div className="sticky bottom-0 border-t border-[#2a1d4d] bg-[#3d2a6d] px-4 py-3">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving || adding}
              onClick={() => void (creating ? saveCreate() : saveEditAndBack())}
              className="rounded-md bg-[#28a745] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#23923d] disabled:opacity-60"
            >
              {saving || adding ? t.saving : t.save}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" />
              {t.back}
            </button>
            {savedFlash ? (
              <span className="max-w-full text-sm font-semibold leading-snug text-emerald-200 sm:max-w-md">
                {savedNeedsApproval ? t.savedRemoderation : t.saved}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const sortedRows = [...rows].sort((a, b) => compareListingServices(a.service, b.service));
  const orderedRows = sortedRows.filter((row) => row.added);
  const inactiveRows = sortedRows.filter((row) => !row.added);
  const phoneInsuranceRows = orderedRows.filter((row) => isListingInsuranceService(row.service));
  const phoneServiceRows = orderedRows.filter((row) => !isListingInsuranceService(row.service));
  const pickerPriceHint = (service: ExtraServicePricing) => {
    const min = service.minPriceEur;
    const max = service.maxPriceEur;
    if (max != null && max > 0) {
      return min != null && min > 0
        ? fillMoney(t.adminDailyCap, { min, max })
        : fillMoney(t.adminDailyMaxOnly, { n: max });
    }
    return showMoney(service.defaultPriceEur ?? 0);
  };
  const openPicker = () => {
    setPickerOpen(true);
    window.setTimeout(() => {
      document.getElementById("partner-service-picker")?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 40);
  };

  /* —— List table view —— */
  return (
    <div className="flex min-h-screen flex-col bg-[#eef2f7]">
      <div className="bg-[#3d2a6d] px-4 py-4 text-white">
        <div className="mx-auto max-w-6xl">
          <h1 className="text-lg font-extrabold sm:text-xl">{t.breadcrumb}</h1>
          <p className="mt-1 text-xs text-white/75">{t.help.replaceAll("€", symbol)}</p>
        </div>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28">
        {error ? <p className="mb-3 text-sm font-medium text-red-600">{error}</p> : null}

        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#0b1f4b]">{t.activeTitle}</h2>
          <button
            type="button"
            onClick={() => (pickerOpen ? setPickerOpen(false) : openPicker())}
            aria-expanded={pickerOpen}
            aria-controls="partner-service-picker"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-[#28a745] px-4 text-sm font-bold text-white hover:bg-[#23923d]"
          >
            <Plus className="h-4 w-4" />
            {t.add.replace("+ ", "")}
          </button>
        </div>

        {pickerOpen ? (
          <ServicePicker
            id="partner-service-picker"
            rows={inactiveRows}
            locale={locale}
            t={t}
            priceHint={pickerPriceHint}
            onAdd={(serviceId) => {
              const row = rowsRef.current.find((item) => item.service.id === serviceId);
              if (row) addToList(row);
            }}
            onCreate={startCreate}
            onClose={() => setPickerOpen(false)}
          />
        ) : null}

        {orderedRows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500">
            {t.empty}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm max-lg:overflow-visible max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none">
            {phoneInsuranceRows.length > 0 ? (
              <h2
                id="partner-insurance-services"
                className="scroll-mt-24 px-3 pb-1 pt-3 text-sm font-extrabold text-[#0b1f4b] max-lg:px-0.5"
              >
                {t.insuranceGroup}
              </h2>
            ) : null}
            <ResponsiveDataList
              breakpoint="lg"
              desktop={
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#e8f5e9] text-xs font-bold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-2 py-2 xl:px-3">{t.colService}</th>
                      <th className="px-2 py-2 xl:px-3">{t.colPrice}</th>
                      <th className="px-2 py-2 xl:px-3">{t.colMin}</th>
                      <th className="px-2 py-2 xl:px-3">{t.colMax}</th>
                      <th className="px-2 py-2 xl:px-3">{t.colCars}</th>
                      <th className="px-2 py-2 xl:px-3" />
                    </tr>
                  </thead>
                  <tbody>
                    {orderedRows.map((row, idx) => {
                      const mandatory = isMandatoryFreeExtra(row.service);
                      const statusLocked = partnerStatusLocked(row.service);
                      const periodFree = isPeriodForcedFreeExtra(row.service);
                      const dailyNum = Number(row.priceEur);
                      const dailyIsZero =
                        mandatory ||
                        periodFree ||
                        !Number.isFinite(dailyNum) ||
                        dailyNum <= 0;
                      const priceCell =
                        row.mode === "off" ? "—" : showMoney(dailyIsZero ? 0 : dailyNum);
                      const periodCell = (raw: string) => {
                        if (row.mode !== "on" || dailyIsZero) return "—";
                        const n = optionalPeriodMoney(raw);
                        return n == null ? "—" : showMoney(n);
                      };
                      const adminDailyMin = row.adminMinDaily;
                      const adminDailyMax = row.adminMaxDaily;
                      const adminPeriodMax = periodFree
                        ? 0
                        : optionalPeriodMoney(row.service.maxPeriodEur);
                      const dailyCapHint =
                        row.mode === "off" || mandatory || periodFree
                          ? null
                          : adminDailyMax != null && adminDailyMax > 0
                            ? adminDailyMin != null && adminDailyMin > 0
                              ? fillMoney(t.adminDailyCap, {
                                  min: adminDailyMin,
                                  max: adminDailyMax,
                                })
                              : fillMoney(t.adminDailyMaxOnly, { n: adminDailyMax })
                            : adminDailyMin != null && adminDailyMin > 0
                              ? t.adminDailyCap
                                  .replaceAll("€", symbol)
                                  .replace("{min}", formatAmountNumber(fromEur(adminDailyMin)))
                                  .replace("{max}", "…")
                              : t.adminNoCap;
                      const periodCapHint =
                        row.mode === "off" || mandatory
                          ? null
                          : periodFree
                            ? t.adminCap.replaceAll("€", symbol).replace("{n}", "0")
                            : adminPeriodMax != null && adminPeriodMax > 0
                              ? fillMoney(t.adminCap, { n: adminPeriodMax })
                              : t.adminNoCap;
                      const carsLabel = carSummary(row.carIds, cars, t.carsCount);
                      const colon = carsLabel.indexOf(":");
                      return (
                        <tr
                          key={row.service.id}
                          className={cn(
                            "border-t border-slate-100",
                            statusLocked
                              ? "border-l-4 border-l-emerald-500 bg-emerald-50"
                              : idx % 2 === 0
                                ? "bg-white"
                                : "bg-[#fafbfd]",
                          )}
                        >
                          <td className="min-w-[150px] px-2 xl:min-w-[200px] py-1.5 align-top xl:px-3">
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <p
                                className="font-bold leading-snug text-[#0b1f4b]"
                                title={
                                  row.service.description
                                    ? localizedExtraCopy(locale, row.service.description, row.service.descriptionI18n)
                                    : undefined
                                }
                              >
                                {localizedExtraCopy(locale, row.service.name, row.service.nameI18n)}
                              </p>
                              {statusLocked ? (
                                <span
                                  title={t.mandatoryLockedTitle}
                                  className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                                >
                                  <Lock className="h-3 w-3" />
                                  {t.mandatoryBadge}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2 py-1.5 align-top xl:px-3 font-semibold text-[#0b1f4b]">
                            <div>{priceCell}</div>
                            {dailyCapHint ? (
                              <p className="text-[10px] font-medium leading-tight text-amber-800/90 xl:whitespace-nowrap">
                                {dailyCapHint}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5 align-top xl:px-3 text-slate-600">
                            <div>{row.mode === "off" ? "—" : periodCell(row.minPeriodEur)}</div>
                            {periodCapHint ? (
                              <p className="text-[10px] font-medium leading-tight text-amber-800/90 xl:whitespace-nowrap">
                                {periodCapHint}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5 align-top xl:px-3 text-slate-600">
                            <div>{row.mode === "off" ? "—" : periodCell(row.maxPeriodEur)}</div>
                            {periodCapHint ? (
                              <p className="text-[10px] font-medium leading-tight text-amber-800/90 xl:whitespace-nowrap">
                                {periodCapHint}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-2 py-1.5 align-top xl:px-3 text-xs leading-snug text-slate-600">
                            <div className="w-[72px] truncate xl:w-[130px]" title={carsLabel}>
                              {colon >= 0 ? (
                                <>
                                  <span className="font-semibold text-[#0b1f4b]">
                                    {carsLabel.slice(0, colon + 1)}
                                  </span>
                                  {carsLabel.slice(colon + 1)}
                                </>
                              ) : (
                                carsLabel
                              )}
                            </div>
                          </td>
                          <td className="py-1.5 pl-1 pr-3 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <OfferModeButtons
                                active={statusLocked ? "on" : row.mode}
                                labels={{ on: t.on, forbidden: t.forbidden, off: t.off }}
                                layout="inline"
                                disabled={statusLocked}
                                disabledTitle={t.mandatoryLockedTitle}
                                onPick={(mode) => applyOfferMode(row, mode)}
                              />
                              {statusLocked && mandatory ? (
                                <span
                                  title={t.mandatoryLockedTitle}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setEditingId(row.service.id)}
                                  title={statusLocked ? t.setPrice : t.edit}
                                  aria-label={statusLocked ? t.setPrice : t.edit}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-sky-200 bg-white text-[#1d6fe8] hover:bg-sky-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {isPartnerOwnService(row.service) ? (
                                <button
                                  type="button"
                                  onClick={() => void removeOwnService(row)}
                                  disabled={deletingId === row.service.id}
                                  title={t.delete}
                                  aria-label={t.delete}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              ) : !partnerServiceAlwaysAdded(row.service) ? (
                                <button
                                  type="button"
                                  onClick={() => removeFromList(row)}
                                  title={t.remove}
                                  aria-label={t.remove}
                                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                                >
                                  <MinusCircle className="h-3.5 w-3.5" />
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              }
              mobile={
                <div className="space-y-1.5">
                  {[...phoneInsuranceRows, ...phoneServiceRows].map((row) => {
                    const mandatory = isMandatoryFreeExtra(row.service);
                    const statusLocked = partnerStatusLocked(row.service);
                    const periodFree = isPeriodForcedFreeExtra(row.service);
                    const dailyNum = Number(row.priceEur);
                    const dailyIsZero =
                      mandatory ||
                      periodFree ||
                      !Number.isFinite(dailyNum) ||
                      dailyNum <= 0;
                    const priceCell =
                      row.mode === "off" ? "—" : showMoney(dailyIsZero ? 0 : dailyNum);
                    const adminDailyMin = row.adminMinDaily;
                    const adminDailyMax = row.adminMaxDaily;
                    const adminPeriodMax = periodFree
                      ? 0
                      : optionalPeriodMoney(row.service.maxPeriodEur);
                    const dailyCapHint =
                      row.mode === "off" || mandatory || periodFree
                        ? null
                        : adminDailyMax != null && adminDailyMax > 0
                          ? adminDailyMin != null && adminDailyMin > 0
                            ? fillMoney(t.adminDailyCap, {
                                min: adminDailyMin,
                                max: adminDailyMax,
                              })
                            : fillMoney(t.adminDailyMaxOnly, { n: adminDailyMax })
                          : adminDailyMin != null && adminDailyMin > 0
                            ? t.adminDailyCap
                                .replaceAll("€", symbol)
                                .replace("{min}", formatAmountNumber(fromEur(adminDailyMin)))
                                .replace("{max}", "…")
                            : t.adminNoCap;
                    const periodCapHint =
                      row.mode === "off" || mandatory
                        ? null
                        : periodFree
                          ? t.adminCap.replaceAll("€", symbol).replace("{n}", "0")
                          : adminPeriodMax != null && adminPeriodMax > 0
                            ? fillMoney(t.adminCap, { n: adminPeriodMax })
                            : t.adminNoCap;
                    const open = openServiceId === row.service.id;
                    const maxCap = row.adminMaxDaily;
                    const dailyLocked = mandatory || periodFree || (maxCap != null && maxCap <= 0);
                    const periodLocked = mandatory || periodFree || dailyIsZero;
                    const canEditPrices = !mandatory;
                    const showExtrasHeading =
                      phoneInsuranceRows.length > 0 &&
                      phoneServiceRows[0]?.service.id === row.service.id;
                    return (
                      <Fragment key={row.service.id}>
                      {showExtrasHeading ? (
                        <p className="px-0.5 pt-1 text-xs font-extrabold uppercase tracking-wide text-slate-500">
                          {t.breadcrumb}
                        </p>
                      ) : null}
                      <article
                        id={`extra-offer-${row.service.id}`}
                        className="scroll-mt-20 scroll-mb-28 rounded-lg border border-slate-200/80 bg-[#f8fafc] px-2 py-1"
                      >
                        <button
                          type="button"
                          disabled={!canEditPrices}
                          onClick={() => {
                            const next = open ? null : row.service.id;
                            setOpenServiceId(next);
                            if (!next) return;
                            window.setTimeout(() => {
                              document.getElementById(`extra-offer-${row.service.id}`)?.scrollIntoView({
                                block: "start",
                                behavior: "smooth",
                              });
                            }, 40);
                          }}
                          className="flex min-h-10 w-full items-center gap-2 py-0.5 text-start disabled:cursor-default"
                          aria-expanded={canEditPrices ? open : undefined}
                          aria-label={
                            canEditPrices
                              ? `${localizedExtraCopy(locale, row.service.name, row.service.nameI18n)} — ${statusLocked ? t.setPrice : t.edit}`
                              : undefined
                          }
                        >
                          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                            {localizedExtraCopy(locale, row.service.name, row.service.nameI18n)}
                          </span>
                          <span className="shrink-0 text-xs font-semibold text-slate-400">{priceCell}</span>
                          {canEditPrices ? (
                            <span className="inline-flex shrink-0 items-center gap-1">
                              {statusLocked ? (
                                <span
                                  title={t.mandatoryLockedTitle}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700"
                                >
                                  <Lock className="h-3.5 w-3.5" />
                                </span>
                              ) : null}
                              <span
                                aria-hidden
                                className={cn(
                                  "inline-flex h-8 w-8 items-center justify-center rounded-md border text-[#1d6fe8]",
                                  open ? "border-[#1d6fe8] bg-sky-50" : "border-sky-200 bg-white",
                                )}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </span>
                            </span>
                          ) : statusLocked ? (
                            <span
                              title={t.mandatoryLockedTitle}
                              className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700"
                            >
                              <Lock className="h-3 w-3" />
                              {t.mandatoryBadge}
                            </span>
                          ) : null}
                        </button>
                        <OfferModeButtons
                          active={statusLocked ? "on" : row.mode}
                          labels={{ on: t.on, forbidden: t.forbidden, off: t.off }}
                          layout="grid"
                          disabled={statusLocked}
                          disabledTitle={t.mandatoryLockedTitle}
                          onPick={(mode) => applyOfferMode(row, mode)}
                        />
                        {isPartnerOwnService(row.service) ? (
                          <button
                            type="button"
                            onClick={() => void removeOwnService(row)}
                            disabled={deletingId === row.service.id}
                            className="mt-1 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border border-rose-200 bg-white text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {t.delete}
                          </button>
                        ) : !partnerServiceAlwaysAdded(row.service) ? (
                          <button
                            type="button"
                            onClick={() => removeFromList(row)}
                            className="mt-1 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white text-xs font-bold text-slate-600 hover:bg-slate-50"
                          >
                            <MinusCircle className="h-3.5 w-3.5" />
                            {t.remove}
                          </button>
                        ) : null}
                        {open && canEditPrices ? (
                          <div className="mt-1 space-y-1.5 border-t border-slate-100 pt-1.5">
                            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                              <label className="block min-w-0">
                                <span className="mb-0.5 block truncate text-[10px] font-semibold text-slate-500">
                                  {t.colPrice}
                                </span>
                                <PartnerEurMoneyInput
                                  eurValue={dailyLocked ? "0" : row.priceEur}
                                  disabled={dailyLocked || row.mode !== "on"}
                                  className="min-h-10 w-full rounded-md border border-slate-200 bg-white font-bold text-[#0b1f4b] disabled:bg-slate-50"
                                  onEurChange={(eur) => {
                                    const result = clampDailyInput(
                                      eur,
                                      row.adminMinDaily,
                                      row.adminMaxDaily,
                                    );
                                    const dailyZero = Number(result.value) <= 0;
                                    setRow(row.service.id, {
                                      priceEur: result.value,
                                      ...(dailyZero ? { minPeriodEur: "", maxPeriodEur: "" } : {}),
                                    });
                                  }}
                                />
                              </label>
                              <label className="block min-w-0">
                                <span className="mb-0.5 block truncate text-[10px] font-semibold text-slate-500">
                                  {t.colMin}
                                </span>
                                <PartnerEurMoneyInput
                                  eurValue={periodLocked ? "" : row.minPeriodEur}
                                  disabled={periodLocked || row.mode !== "on"}
                                  placeholder="—"
                                  className="min-h-10 w-full rounded-md border border-slate-200 bg-white font-bold text-[#0b1f4b] disabled:bg-slate-50"
                                  onEurChange={(eur) => {
                                    const result = clampPeriodInput(eur, adminPeriodMax);
                                    setRow(row.service.id, { minPeriodEur: result.value });
                                  }}
                                />
                              </label>
                              <label className="block min-w-0">
                                <span className="mb-0.5 block truncate text-[10px] font-semibold text-slate-500">
                                  {t.colMax}
                                </span>
                                <PartnerEurMoneyInput
                                  eurValue={periodLocked ? "" : row.maxPeriodEur}
                                  disabled={periodLocked || row.mode !== "on"}
                                  placeholder="—"
                                  className="min-h-10 w-full rounded-md border border-slate-200 bg-white font-bold text-[#0b1f4b] disabled:bg-slate-50"
                                  onEurChange={(eur) => {
                                    const result = clampPeriodInput(eur, adminPeriodMax);
                                    setRow(row.service.id, { maxPeriodEur: result.value });
                                  }}
                                />
                              </label>
                            </div>
                            {dailyCapHint || periodCapHint ? (
                              <p className="text-[10px] font-medium leading-tight text-amber-800">
                                {[dailyCapHint, periodCapHint].filter(Boolean).join(" · ")}
                              </p>
                            ) : null}
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] font-semibold text-slate-500">{t.colCars}</p>
                              <div className="flex items-center gap-3 text-[11px] font-semibold">
                                <button
                                  type="button"
                                  className="min-h-10 text-[#1d6fe8]"
                                  disabled={row.mode === "off"}
                                  onClick={() =>
                                    setRow(row.service.id, { carIds: cars.map((car) => car.id) })
                                  }
                                >
                                  {t.selectAll}
                                </button>
                                <button
                                  type="button"
                                  className="min-h-10 text-slate-500"
                                  disabled={row.mode === "off"}
                                  onClick={() => setRow(row.service.id, { carIds: [] })}
                                >
                                  {t.reset}
                                </button>
                              </div>
                            </div>
                            <PartnerExtraCarPicker
                              cars={cars}
                              selectedIds={row.carIds}
                              onChange={(ids) => setRow(row.service.id, { carIds: ids })}
                              locale={locale}
                              disabled={row.mode === "off"}
                              compact
                            />
                            <button
                              type="button"
                              onClick={() => setOpenServiceId(null)}
                              className="min-h-10 w-full rounded-md bg-slate-200 text-sm font-bold text-slate-700"
                            >
                              {t.done}
                            </button>
                          </div>
                        ) : null}
                      </article>
                      </Fragment>
                    );
                  })}
                </div>
              }
            />
          </div>
        )}
      </main>

      <div className="sticky bottom-0 border-t border-[#2a1d4d] bg-[#3d2a6d] px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openPicker}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#28a745] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#23923d]"
          >
            <Plus className="h-4 w-4" />
            {t.add.replace("+ ", "")}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveAll()}
            className="rounded-md bg-white/15 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/25 disabled:opacity-60"
          >
            {saving ? t.saving : t.save}
          </button>
          {savedFlash ? (
            <span className="max-w-full text-sm font-semibold leading-snug text-emerald-200 sm:max-w-md">
              {savedNeedsApproval ? t.savedRemoderation : t.saved}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
