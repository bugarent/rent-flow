"use client";

import { MobileDataCard, MobileDataRow, ResponsiveDataList } from "@/components/ui/responsive-data-list";
import { PartnerDeliveryPriceCell } from "@/components/partner/partner-delivery-price-cell";
import { cn } from "@/lib/utils";
import type { DeliveryCopy } from "./delivery-copy";
import { DeliveryStatusSwitch } from "./delivery-status-switch";
import { cityKey, placeLabel, translatedCity, type DeliveryRowState } from "./delivery-types";

type Handlers = {
  togglingId: string | null;
  onToggle: (id: string, enabled: boolean) => void;
  onUpdate: (id: string, patch: Partial<DeliveryRowState>) => void;
  onPriceCapped: (max: string) => void;
};

function groupByCity(rows: DeliveryRowState[]) {
  const map = new Map<string, DeliveryRowState[]>();
  for (const row of rows) {
    const key = cityKey(row.location);
    map.set(key, [...(map.get(key) || []), row]);
  }
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/** Tour start places: status and start/transfer price. Fleet delivery columns stay in DeliveryRowsTable. */
export function TourTransferRowsTable({
  rows,
  locale,
  t,
  ...h
}: { rows: DeliveryRowState[]; locale: string; t: DeliveryCopy } & Handlers) {
  const grouped = groupByCity(rows);

  const statusSwitch = (row: DeliveryRowState) => (
    <DeliveryStatusSwitch
      checked={row.enabled}
      disabled={h.togglingId === row.location.id}
      onLabel={t.statusOn}
      offLabel={t.statusOff}
      onChange={(next) => h.onToggle(row.location.id, next)}
    />
  );

  const priceCell = (row: DeliveryRowState, align?: "end") => (
    <PartnerDeliveryPriceCell
      priceEur={row.priceEur}
      maxDeliveryPriceEur={row.maxDeliveryPriceEur}
      disabled={!row.enabled}
      freeLabel={t.free}
      maxLabel={t.maxHint}
      align={align}
      onPriceChange={(eur) => h.onUpdate(row.location.id, { priceEur: eur })}
      onCapped={h.onPriceCapped}
    />
  );

  const desktop = (
    <table className="min-w-full text-left text-sm">
      <thead className="bg-[#e8f5e9] text-xs font-bold uppercase tracking-wide text-slate-600">
        <tr>
          <th className="px-3 py-2.5">{t.city}</th>
          <th className="px-3 py-2.5">{t.place}</th>
          <th className="w-24 px-3 py-2.5">{t.statusOn}</th>
          <th className="px-3 py-2.5">{t.oneWay}</th>
        </tr>
      </thead>
      <tbody>
        {grouped.map(([, cityRows]) =>
          cityRows.map((row, idx) => (
            <tr
              key={row.location.id}
              className={cn(idx % 2 === 0 ? "bg-white" : "bg-[#f7fafc]", "border-t border-slate-100")}
            >
              <td className="px-3 py-2.5 align-middle font-bold text-[#0b1f4b]">
                {idx === 0 ? translatedCity(cityRows[0].location, locale) : ""}
              </td>
              <td className="px-3 py-2.5 align-middle font-semibold text-[#0b1f4b]">
                {placeLabel(row.location, locale)}
              </td>
              <td className="px-3 py-2.5 align-middle">{statusSwitch(row)}</td>
              <td className="px-3 py-2.5 align-middle">{priceCell(row)}</td>
            </tr>
          )),
        )}
      </tbody>
    </table>
  );

  const mobile = (
    <>
      {grouped.map(([, cityRows]) =>
        cityRows.map((row) => (
          <MobileDataCard key={row.location.id}>
            <MobileDataRow label={t.city}>{translatedCity(row.location, locale)}</MobileDataRow>
            <MobileDataRow label={t.place}>
              <span className="text-end text-[#0b1f4b]">{placeLabel(row.location, locale)}</span>
            </MobileDataRow>
            <MobileDataRow label={t.statusOn}>{statusSwitch(row)}</MobileDataRow>
            <MobileDataRow label={t.oneWay}>{priceCell(row, "end")}</MobileDataRow>
          </MobileDataCard>
        )),
      )}
    </>
  );

  return (
    <div className="max-md:border-0 max-md:bg-transparent max-md:p-2 max-md:shadow-none">
      <ResponsiveDataList desktop={desktop} mobile={mobile} />
    </div>
  );
}
