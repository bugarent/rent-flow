import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { prisma } from "@/lib/prisma";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listExtraServices } from "@/lib/server/extras-store";
import { scopeExtrasToPartner } from "@/lib/server/extras/partner-country-scope";
import {
  listPartnerCustomExtrasAsPricing,
} from "@/lib/server/partner-custom-extras-store";
import {
  readPartnerExtraPrefs,
  writePartnerExtraPrefs,
  type PartnerExtraPref,
} from "@/lib/server/partner-extras-prefs-store";
import { listPartnerCarsForExtras } from "@/lib/server/partner-extras-fleet";
import {
  capPartnerMaxPeriod,
  clampPartnerDailyPrice,
  isMandatoryExtra,
  isMandatoryFreeExtra,
  isPeriodForcedFreeExtra,
  optionalPeriodMoney,
} from "@/lib/extras/pricing";
import { isCrossBorderExtra } from "@/lib/extras/cross-border";
import {
  partnerCabinetDefaults,
  partnerServiceAlwaysAdded,
  partnerStatusLocked,
} from "@/lib/extras/partner-service-choice";
import { syncListingExtraPrices } from "@/lib/server/sync-listing-extra-prices";
import { withTplPartnerChoice } from "@/lib/extras/tpl-partner-choice";
import { partnerMayToggleTpl } from "@/lib/server/tpl-partner-choice-store";
import { runAfterResponse } from "@/lib/server/after-response";

async function resolvePartnerId(userId: string, email?: string | null): Promise<string> {
  try {
    const { resolveActivePartner } = await import("@/lib/server/active-partner");
    const active = await resolveActivePartner(userId, email);
    if (active?.id) return active.id;
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  try {
    const partner = await prisma.partner.findUnique({ where: { userId } });
    if (partner?.id) return partner.id;
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  const local = loadLocalPartner();
  if (userId === LOCAL_PARTNER_ID || local?.id === userId || (email && local?.email === email)) {
    return LOCAL_PARTNER_ID;
  }
  return userId || LOCAL_PARTNER_ID;
}

function periodCeiling(
  adminMax: number | null | undefined,
  partnerMax: number | null,
): number | null {
  return partnerMax ?? optionalPeriodMoney(adminMax);
}

async function partnerCatalog(partnerId: string, opts: { scoped?: boolean } = {}) {
  const [global, customs] = await Promise.all([
    listExtraServices({ activeOnly: true }),
    listPartnerCustomExtrasAsPricing(partnerId, { activeOnly: true }),
  ]);
  const byId = new Map(global.map((s) => [s.id, s]));
  for (const custom of customs) {
    if (!byId.has(custom.id)) byId.set(custom.id, custom);
  }
  const sorted = Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  return opts.scoped === false ? sorted : scopeExtrasToPartner(sorted, partnerId);
}

function cleanCarIds(raw: unknown, allowed: Set<string>): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids = [
    ...new Set(
      raw
        .map((id) => String(id || "").trim())
        .filter(Boolean),
    ),
  ];
  // If fleet listing failed / empty, do not wipe client selections.
  if (!allowed.size) return ids;
  const filtered = ids.filter((id) => allowed.has(id));
  // Keep originals when none matched (id drift) so saves are not silently emptied.
  if (!filtered.length && ids.length) return ids;
  return filtered;
}

export async function GET() {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const [catalogRaw, prefsRaw, fleet, canToggleTpl] = await Promise.all([
      partnerCatalog(partnerId),
      readPartnerExtraPrefs(partnerId),
      listPartnerCarsForExtras(session, partnerId),
      partnerMayToggleTpl(partnerId),
    ]);
    const catalog = withTplPartnerChoice(catalogRaw, canToggleTpl);
    const cars = fleet.cars;
    const allCarIds = cars.map((c) => c.id);
    // Heal On + empty/missing carIds so already-published listings show every car checked.
    const { ensurePartnerOnExtrasSelectAll } = await import(
      "@/lib/server/ensure-on-extras-car-ids"
    );
    const healedPrefs = await ensurePartnerOnExtrasSelectAll({
      partnerId,
      allCarIds,
      userId: session.user.id,
      email: session.user.email,
    });
    const catalogById = new Map(catalog.map((service) => [service.id, service]));
    // Clamp in memory for the response only — price clamps stay GET-only.
    const prefs = healedPrefs.map((pref) => {
      const service = catalogById.get(pref.extraServiceId);
      if (!service) return pref;
      if (isPeriodForcedFreeExtra(service) && !pref.forbidden) {
        if (pref.priceEur === 0 && pref.minPeriodEur == null && pref.maxPeriodEur == null) return pref;
        return { ...pref, priceEur: 0, minPeriodEur: null, maxPeriodEur: null };
      }
      const { maxPeriodEur, capped } = capPartnerMaxPeriod(service.maxPeriodEur, pref.maxPeriodEur);
      let minPeriodEur = optionalPeriodMoney(pref.minPeriodEur);
      const ceiling = periodCeiling(service.maxPeriodEur, maxPeriodEur);
      const minLowered = minPeriodEur != null && ceiling != null && minPeriodEur > ceiling;
      if (minLowered) minPeriodEur = ceiling;
      const priceEur = pref.forbidden
        ? 0
        : clampPartnerDailyPrice(service.minPriceEur, service.maxPriceEur, pref.priceEur);
      const priceChanged = priceEur !== Number(pref.priceEur);
      if (!capped && !minLowered && !priceChanged) return pref;
      return { ...pref, maxPeriodEur, minPeriodEur, priceEur };
    });
    const prefById = new Map(prefs.map((p) => [p.extraServiceId, p]));
    const { partnerExtraIsOn, resolveOnExtraCarIds } = await import(
      "@/lib/extras/partner-extra-pref"
    );

    const items = catalog
      .filter((service) => {
        if (!isCrossBorderExtra(service)) return true;
        const pref = prefById.get(service.id);
        return Boolean(pref?.enabled) && !pref?.forbidden;
      })
      .map((service) => {
      const mandatory = isMandatoryExtra(service);
      const mandatoryFree = isMandatoryFreeExtra(service);
      const pref = prefById.get(service.id);
      const { added, enabled, forbidden, priceEur: defaultPrice } = partnerCabinetDefaults(
        service,
        pref,
        fleet.usedOnCar(service),
      );
      const max = service.maxPriceEur;
      // On → every car checked; omitted/empty heal to the full fleet.
      const carIds =
        mandatory || partnerExtraIsOn(pref)
          ? resolveOnExtraCarIds(pref, allCarIds)
          : Array.isArray(pref?.carIds)
            ? pref.carIds.map(String)
            : allCarIds;
      return {
        service,
        added,
        enabled,
        forbidden,
        priceEur: defaultPrice,
        maxPriceEur: max,
        minPeriodEur: mandatoryFree || forbidden ? null : pref?.minPeriodEur ?? null,
        maxPeriodEur: mandatoryFree || forbidden ? null : pref?.maxPeriodEur ?? null,
        carIds,
      };
    });

    return NextResponse.json({ partnerId, items, cars });
  } catch (error) {
    console.error("[partners/extras-prefs GET]", error);
    return NextResponse.json({ error: "Could not load extras preferences" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const body = await req.json();
    const raw = Array.isArray(body?.prefs) ? body.prefs : Array.isArray(body) ? body : [];
    const [catalogRaw, fleet, canToggleTpl] = await Promise.all([
      partnerCatalog(partnerId, { scoped: false }),
      listPartnerCarsForExtras(session, partnerId),
      partnerMayToggleTpl(partnerId),
    ]);
    const catalog = withTplPartnerChoice(catalogRaw, canToggleTpl);
    const visibleCatalog = withTplPartnerChoice(
      await scopeExtrasToPartner(catalogRaw, partnerId),
      canToggleTpl,
    );
    const cars = fleet.cars;
    const visibleIds = new Set(visibleCatalog.map((s) => s.id));
    const byId = new Map(catalog.map((s) => [s.id, s]));
    const allowedCarIds = new Set(cars.map((c) => c.id));

    const next: PartnerExtraPref[] = [];
    for (const row of raw) {
      const id = String(row?.extraServiceId || "").trim();
      const service = byId.get(id);
      if (!service) continue;
      const mandatory = isMandatoryExtra(service);
      const locked = partnerStatusLocked(service);
      const fleetWideChoice = Boolean(service.partnerCanToggleTpl);
      const mandatoryFree = isMandatoryFreeExtra(service);
      const forbidden = locked ? false : Boolean(row?.forbidden);
      const cleanedIds = cleanCarIds(row?.carIds, allowedCarIds);
      const allIds = [...allowedCarIds];
      const enabled = locked ? true : forbidden ? true : Boolean(row?.enabled);
      // On with omitted/empty carIds → every car. Partner excludes cars via a non-empty subset.
      // Off/forbid with [] must still hit every listing (otherwise cars stay "enabled").
      const carIds = fleetWideChoice
        ? undefined
        : mandatory
        ? allIds
        : cleanedIds !== undefined
          ? cleanedIds.length === 0
            ? allIds
            : cleanedIds
          : allIds;
      let minPeriodEur =
        mandatoryFree || forbidden || isPeriodForcedFreeExtra(service)
          ? null
          : optionalPeriodMoney(row?.minPeriodEur);
      let maxPeriodEur =
        mandatoryFree || forbidden || isPeriodForcedFreeExtra(service)
          ? null
          : optionalPeriodMoney(row?.maxPeriodEur);
      if (!mandatoryFree && !forbidden && !isPeriodForcedFreeExtra(service)) {
        maxPeriodEur = capPartnerMaxPeriod(service.maxPeriodEur, maxPeriodEur).maxPeriodEur;
      }
      const ceiling = periodCeiling(service.maxPeriodEur, maxPeriodEur);
      if (minPeriodEur != null && ceiling != null && minPeriodEur > ceiling) {
        minPeriodEur = ceiling;
      }
      const added = partnerServiceAlwaysAdded(service)
        ? true
        : typeof row?.added === "boolean"
          ? row.added
          : undefined;
      next.push({
        extraServiceId: id,
        enabled,
        forbidden,
        ...(added !== undefined ? { added } : {}),
        priceEur:
          mandatoryFree || forbidden || isPeriodForcedFreeExtra(service)
            ? 0
            : clampPartnerDailyPrice(service.minPriceEur, service.maxPriceEur, Number(row?.priceEur)),
        minPeriodEur,
        maxPeriodEur,
        ...(carIds ? { carIds } : {}),
      });
    }

    // Keep rows the equipment panel does not show: the cross-border master toggle and
    // country-limited services hidden for this partner.
    const existing = await readPartnerExtraPrefs(partnerId);
    for (const pref of existing) {
      const svc = byId.get(pref.extraServiceId);
      if (!svc || (!isCrossBorderExtra(svc) && visibleIds.has(svc.id))) continue;
      if (next.some((p) => p.extraServiceId === pref.extraServiceId)) continue;
      next.push(pref);
    }

    const saved = await writePartnerExtraPrefs(partnerId, next);
    const catalogById = new Map(catalog.map((service) => [service.id, service]));
    const carIds = cars.map((car) => car.id);
    const prices = saved.map((pref) => {
      const service = catalogById.get(pref.extraServiceId);
      const forbidden = Boolean(pref.forbidden);
      const enabled = forbidden ? true : Boolean(pref.enabled);
      const keepRow = Boolean(service && partnerStatusLocked(service));
      return {
        extraServiceId: pref.extraServiceId,
        slug: service?.slug,
        name: service?.name,
        priceEur: forbidden || !enabled ? 0 : Number(pref.priceEur) || 0,
        enabled: keepRow ? true : enabled,
        forbidden: keepRow ? false : forbidden,
        keepRow,
        ...(pref.carIds ? { carIds: pref.carIds } : {}),
      };
    });
    // Prefs are durable now; listing CarExtra sync + revalidate run after the response
    // so the cabinet Save button is not blocked on every car row update.
    runAfterResponse(async () => {
      try {
        await syncListingExtraPrices({
          carIds,
          userId: session.user.id,
          email: session.user.email,
          partnerId,
          remoderate: false,
          prices,
        });
      } catch (error) {
        console.error("[partners/extras-prefs PUT] listing sync", error);
      }
    });
    return NextResponse.json({
      ok: true,
      prefs: saved,
      listingsUpdated: 0,
      listingsRemoderated: 0,
    });
  } catch (error) {
    console.error("[partners/extras-prefs PUT]", error);
    return NextResponse.json({ error: "Could not save extras preferences" }, { status: 500 });
  }
}
