import "server-only";

import { DEPOSIT_MAX_PERCENT, DEPOSIT_MIN_PERCENT } from "@/lib/brand";
import { clampSiteDiscountPercent } from "@/lib/pricing/booking-discount";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { ensureDataDir, resolveDataFile } from "@/lib/server/data-paths";
import { readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import { revalidatePublishedContent } from "@/lib/server/revalidate-public-content";

export type TourBookingSettings = {
  depositPercent: number;
  siteDiscountPercent: number;
  partnerDiscountByKey: Record<string, number>;
};

const cache = createTtlCache<TourBookingSettings>(15_000);

function defaults(): TourBookingSettings {
  return { depositPercent: 0, siteDiscountPercent: 0, partnerDiscountByKey: {} };
}

function clampDeposit(value: unknown) {
  const n = Math.trunc(Number(value) || 0);
  return Math.min(DEPOSIT_MAX_PERCENT, Math.max(DEPOSIT_MIN_PERCENT, n));
}

function clampPartner(value: unknown) {
  const n = Math.trunc(Number(value) || 0);
  return Math.min(90, Math.max(0, n));
}

function normalize(raw: Partial<TourBookingSettings> | null | undefined): TourBookingSettings {
  const base = defaults();
  if (!raw || typeof raw !== "object") return base;
  const depositPercent = clampDeposit(raw.depositPercent);
  const partnerDiscountByKey: Record<string, number> = {};
  if (raw.partnerDiscountByKey && typeof raw.partnerDiscountByKey === "object") {
    for (const [key, value] of Object.entries(raw.partnerDiscountByKey)) {
      const id = String(key || "").trim();
      if (!id) continue;
      partnerDiscountByKey[id] = clampPartner(value);
    }
  }
  return {
    depositPercent,
    siteDiscountPercent: clampSiteDiscountPercent(raw.siteDiscountPercent, depositPercent),
    partnerDiscountByKey,
  };
}

async function storePath() {
  return resolveDataFile("admin", "tour-booking-settings.json");
}

function parse(text: string | null): TourBookingSettings {
  if (!text) return defaults();
  try {
    return normalize(JSON.parse(text) as Partial<TourBookingSettings>);
  } catch {
    return defaults();
  }
}

export async function getTourBookingSettings(): Promise<TourBookingSettings> {
  const hit = cache.get();
  if (hit) return hit;
  try {
    const next = parse(await readFile(await storePath(), "utf8"));
    cache.set(next);
    return next;
  } catch {
    const next = defaults();
    cache.set(next);
    return next;
  }
}

export function partnerTourDiscountPercent(settings: TourBookingSettings, keys: Array<string | null | undefined>) {
  for (const key of keys) {
    const id = String(key || "").trim();
    if (!id) continue;
    const value = settings.partnerDiscountByKey[id];
    if (typeof value === "number") return clampPartner(value);
  }
  return 0;
}

async function writeSettings(change: (current: TourBookingSettings) => TourBookingSettings) {
  const path = await storePath();
  const next = await withStoreLock(path, async () => {
    const current = parse(await readFileForUpdate(path));
    const saved = normalize(change(current));
    await ensureDataDir("admin");
    await writeFile(path, JSON.stringify(saved, null, 2), "utf8");
    return saved;
  });
  cache.set(next);
  revalidatePublishedContent();
  return next;
}

export async function saveTourBookingPlatformPercents(input: {
  depositPercent: number;
  siteDiscountPercent: number;
}) {
  return writeSettings((current) => ({
    ...current,
    depositPercent: input.depositPercent,
    siteDiscountPercent: input.siteDiscountPercent,
  }));
}

export async function savePartnerTourDiscount(keys: string[], percent: number) {
  const cleanKeys = [...new Set(keys.map((key) => String(key || "").trim()).filter(Boolean))];
  if (!cleanKeys.length) throw new Error("Tour partner not found");
  const nextPercent = clampPartner(percent);
  return writeSettings((current) => {
    const partnerDiscountByKey = { ...current.partnerDiscountByKey };
    for (const key of cleanKeys) partnerDiscountByKey[key] = nextPercent;
    return { ...current, partnerDiscountByKey };
  });
}
