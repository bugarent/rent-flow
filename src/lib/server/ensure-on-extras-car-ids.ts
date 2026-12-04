import "server-only";

import { join } from "node:path";
import { dataRoot } from "@/lib/persistent-paths";
import { mkdir, readFile, writeFile } from "@/lib/server/durable-fs";
import {
  partnerExtraIsOn,
  resolveOnExtraCarIds,
} from "@/lib/extras/partner-extra-pref";
import {
  readAllPartnerExtraPrefs,
  readPartnerExtraPrefs,
  writePartnerExtraPrefs,
  type PartnerExtraPref,
} from "@/lib/server/partner-extras-prefs-store";
import { syncListingExtraPrices } from "@/lib/server/sync-listing-extra-prices";
import { listExtraServices } from "@/lib/server/extras-store";
import { listPartnerCustomExtrasAsPricing } from "@/lib/server/partner-custom-extras-store";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listFileCars } from "@/lib/server/partner-cars-store";

const SELECT_ALL_FLAG = join(dataRoot(), "on-extras-select-all-v1.json");

function sameIdSet(a: string[] | undefined, b: string[]): boolean {
  if (!a) return false;
  if (a.length !== b.length) return false;
  const left = new Set(a);
  return b.every((id) => left.has(id));
}

function fleetMissingFrom(carIds: string[] | undefined, fleet: string[]): boolean {
  if (!fleet.length) return false;
  if (!Array.isArray(carIds) || carIds.length === 0) return true;
  const have = new Set(carIds.map((id) => String(id || "").trim()).filter(Boolean));
  return fleet.some((id) => !have.has(id));
}

/**
 * On prefs with missing/empty carIds become every current car ad.
 * With `includePartial`, any On pref that omits some fleet cars is expanded too
 * (one-time heal for already-published listings).
 */
export function backfillOnExtraCarIds(
  prefs: PartnerExtraPref[],
  allCarIds: string[],
  opts?: { includePartial?: boolean },
): { prefs: PartnerExtraPref[]; changed: boolean } {
  const fleet = [...new Set(allCarIds.map((id) => String(id || "").trim()).filter(Boolean))];
  let changed = false;
  const next = prefs.map((pref) => {
    if (!partnerExtraIsOn(pref)) return pref;
    if (!fleet.length) return pref;
    const emptyOrMissing = !Array.isArray(pref.carIds) || pref.carIds.length === 0;
    const partial = Boolean(opts?.includePartial) && fleetMissingFrom(pref.carIds, fleet);
    if (!emptyOrMissing && !partial) return pref;
    if (sameIdSet(pref.carIds, fleet)) return pref;
    changed = true;
    return { ...pref, carIds: fleet };
  });
  return { prefs: next, changed };
}

async function carIdsForPartner(partnerId: string): Promise<string[]> {
  const ids = new Set<string>();
  const bare = partnerId.replace(/^file-partner-/, "");
  const candidates = [...new Set([partnerId, bare, bare ? `file-partner-${bare}` : ""].filter(Boolean))];
  try {
    const rows = await prisma.car.findMany({
      where: { partnerId: { in: candidates } },
      select: { id: true },
    });
    for (const row of rows) ids.add(row.id);
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  try {
    for (const car of await listFileCars()) {
      const pid = String(car.partnerId || "");
      if (candidates.includes(pid) || candidates.includes(pid.replace(/^file-partner-/, ""))) {
        ids.add(car.id);
      }
    }
  } catch {
    /* optional */
  }
  return [...ids];
}

async function syncPrefsToListings(input: {
  partnerId: string;
  allCarIds: string[];
  prefs: PartnerExtraPref[];
  userId?: string;
  email?: string | null;
}) {
  if (!input.allCarIds.length) return;
  const [catalog, customs] = await Promise.all([
    listExtraServices({ activeOnly: false }),
    listPartnerCustomExtrasAsPricing(input.partnerId, { activeOnly: false }).catch(() => []),
  ]);
  const byId = new Map(catalog.map((service) => [service.id, service]));
  for (const custom of customs) {
    if (!byId.has(custom.id)) byId.set(custom.id, custom);
  }
  await syncListingExtraPrices({
    carIds: input.allCarIds,
    partnerId: input.partnerId,
    userId: input.userId || input.partnerId,
    email: input.email ?? null,
    remoderate: false,
    prices: input.prefs.map((pref) => {
      const service = byId.get(pref.extraServiceId);
      const forbidden = Boolean(pref.forbidden);
      const enabled = forbidden ? true : Boolean(pref.enabled);
      return {
        extraServiceId: pref.extraServiceId,
        slug: service?.slug,
        name: service?.name,
        priceEur: forbidden || !enabled ? 0 : Number(pref.priceEur) || 0,
        enabled,
        forbidden,
        ...(pref.carIds ? { carIds: pref.carIds } : {}),
      };
    }),
  });
}

async function selectAllFlagDone(): Promise<boolean> {
  try {
    const raw = await readFile(SELECT_ALL_FLAG, "utf8");
    const parsed = JSON.parse(raw) as { done?: boolean };
    return Boolean(parsed?.done);
  } catch {
    return false;
  }
}

async function markSelectAllFlagDone() {
  await mkdir(dataRoot(), { recursive: true });
  await writeFile(
    SELECT_ALL_FLAG,
    JSON.stringify({ done: true, at: new Date().toISOString() }),
    "utf8",
  );
}

let selectAllBackfillTask: Promise<void> | null = null;

/**
 * One-time: every On pref for every partner gets the full current fleet (empty + partial).
 * After this, partners may uncheck individual cars; later GETs only heal empty/missing.
 */
export async function runOnceOnExtrasSelectAllBackfill(): Promise<void> {
  if (selectAllBackfillTask) return selectAllBackfillTask;
  selectAllBackfillTask = (async () => {
    if (await selectAllFlagDone()) return;
    try {
      const all = await readAllPartnerExtraPrefs();
      for (const [partnerId, prefs] of Object.entries(all)) {
        const fleet = await carIdsForPartner(partnerId);
        const { prefs: next, changed } = backfillOnExtraCarIds(prefs, fleet, {
          includePartial: true,
        });
        if (!changed) continue;
        const saved = await writePartnerExtraPrefs(partnerId, next);
        try {
          await syncPrefsToListings({
            partnerId,
            allCarIds: fleet,
            prefs: saved,
          });
        } catch (error) {
          console.warn("[runOnceOnExtrasSelectAllBackfill] sync", partnerId, error);
        }
      }
      await markSelectAllFlagDone();
    } catch (error) {
      console.warn("[runOnceOnExtrasSelectAllBackfill]", error);
      // Allow a later request to retry if the first attempt failed mid-way.
      selectAllBackfillTask = null;
    }
  })();
  return selectAllBackfillTask;
}

/**
 * Materialize On + empty/missing carIds onto the fleet and sync listing rows.
 * Call from the equipment GET so already-published partners heal without a manual Save.
 */
export async function ensurePartnerOnExtrasSelectAll(input: {
  partnerId: string;
  allCarIds: string[];
  userId?: string;
  email?: string | null;
}): Promise<PartnerExtraPref[]> {
  // First open after deploy also heals every partner (empty + partial → all cars).
  await runOnceOnExtrasSelectAllBackfill();

  const existing = await readPartnerExtraPrefs(input.partnerId);
  const { prefs, changed } = backfillOnExtraCarIds(existing, input.allCarIds);
  if (!changed) return existing;
  const saved = await writePartnerExtraPrefs(input.partnerId, prefs);
  try {
    await syncPrefsToListings({
      partnerId: input.partnerId,
      allCarIds: input.allCarIds,
      prefs: saved,
      userId: input.userId,
      email: input.email,
    });
  } catch (error) {
    console.warn("[ensurePartnerOnExtrasSelectAll] listing sync", error);
  }
  return saved;
}

/**
 * When a partner uploads a new car while an extra stays On, that car is checked too.
 * Legacy omitted carIds already mean fleet-wide — only explicit lists need the new id.
 */
export async function attachNewCarToOnExtras(input: {
  partnerId: string;
  carId: string;
  allCarIds?: string[];
  userId?: string;
  email?: string | null;
}): Promise<PartnerExtraPref[]> {
  const carId = String(input.carId || "").trim();
  const partnerId = String(input.partnerId || "").trim();
  if (!carId || !partnerId) return [];

  const existing = await readPartnerExtraPrefs(partnerId);
  let changed = false;
  const next = existing.map((pref) => {
    if (!partnerExtraIsOn(pref)) return pref;
    // Omitted carIds = already every car (including this new one).
    if (!Array.isArray(pref.carIds)) return pref;
    if (pref.carIds.length === 0) {
      const fleet = resolveOnExtraCarIds(pref, [...(input.allCarIds || []), carId, ...pref.carIds]);
      if (!fleet.includes(carId)) fleet.push(carId);
      changed = true;
      return { ...pref, carIds: [...new Set(fleet)] };
    }
    if (pref.carIds.includes(carId)) return pref;
    changed = true;
    return { ...pref, carIds: [...pref.carIds, carId] };
  });
  if (!changed) return existing;

  const saved = await writePartnerExtraPrefs(partnerId, next);
  try {
    const onPrefs = saved.filter((pref) => partnerExtraIsOn(pref));
    if (onPrefs.length) {
      await syncPrefsToListings({
        partnerId,
        allCarIds: [carId],
        prefs: onPrefs.map((pref) => ({
          ...pref,
          carIds: Array.isArray(pref.carIds) ? pref.carIds : [carId],
        })),
        userId: input.userId,
        email: input.email,
      });
    }
  } catch (error) {
    console.warn("[attachNewCarToOnExtras] listing sync", error);
  }
  return saved;
}
