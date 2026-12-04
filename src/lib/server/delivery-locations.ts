import { dataRoot } from "@/lib/persistent-paths";
import "server-only";

import { mkdir, readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  revalidatePublicData,
  revalidatePublishedContent,
} from "@/lib/server/revalidate-public-content";
import { CATALOG_AIRPORTS } from "@/lib/catalog/airports";
import {
  findSearchPlace,
  isCityLocationCode,
  locationCodesEqual,
  normalizeLocationCode,
} from "@/lib/catalog/search-places";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { parseIso2List } from "@/lib/partner";
import {
  DEFAULT_DELIVERY_MAX_EUR,
  localizeJsonName,
  normalizeMaxFreeAfterDays,
  type DeliveryLocationView,
  type ResolvedDeliveryRow,
} from "@/lib/delivery/pricing";
import { toNumber } from "@/lib/utils";
import type { SearchAirportOption } from "@/components/search/airport-search";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { createTtlCache } from "@/lib/server/ttl-cache";
import { publicListingStatusWhere, publicPartnerWhere } from "@/lib/cars/listing-visibility";

const DATA_DIR = dataRoot();
const DATA_FILE = join(DATA_DIR, "delivery-locations.json");
/** Public search places change rarely; 60s cuts Neon wakeups from homepage + /cars fan-out. */
const searchAirportsCache = createTtlCache<SearchAirportOption[]>(60_000);
/** Full catalog (active + inactive). Callers that need activeOnly filter in memory. */
const deliveryLocationsCache = createTtlCache<DeliveryLocationView[]>(60_000);
let deliveryLocationsInflight: Promise<DeliveryLocationView[]> | null = null;

type StoredDeliveryLocation = DeliveryLocationView & {
  createdAt: string;
  updatedAt: string;
};

function airportLabel(iata: string, name: unknown, _cityName?: unknown) {
  const airportName = localizeJsonName(name, iata);
  return `${airportName} (${iata})`;
}

async function readFileStore(): Promise<StoredDeliveryLocation[]> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return normalizeStoredRows(parsed);
  } catch {
    return [];
  }
}

/**
 * Change the saved locations list. The latest saved list is re-read inside the
 * lock; if it cannot be read or parsed, nothing is written (no rows are lost).
 */
async function mutateFileStore<T>(
  update: (rows: StoredDeliveryLocation[]) => { rows: StoredDeliveryLocation[] | null; result: T },
): Promise<T> {
  return withStoreLock(DATA_FILE, async () => {
    const raw = await readFileForUpdate(DATA_FILE);
    let current: StoredDeliveryLocation[] = [];
    if (raw != null) {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) throw new Error("Saved delivery locations are unreadable. Nothing was changed.");
      current = normalizeStoredRows(parsed);
    }
    const { rows, result } = update(current);
    if (rows) await writeFileStore(rows);
    return result;
  });
}

function normalizeStoredRows(parsed: unknown[]): StoredDeliveryLocation[] {
  return parsed.map((row, index) => {
      const item = row as Partial<StoredDeliveryLocation>;
      const rawCode = String(item.iata || item.airportId || "");
      const code = rawCode ? normalizeLocationCode(rawCode) : "";
      const place = code ? findSearchPlace(code) : undefined;
      const kind = item.kind ?? place?.kind ?? (isCityLocationCode(code) ? "city" : "airport");
      return {
        id: String(item.id || `delivery-${index}`),
        airportId: String(item.airportId || code),
        iata: code,
        label: String(item.label || place?.label || item.iata || "Location"),
        country: String(item.country || place?.cityName || ""),
        countryIso2: String(item.countryIso2 || place?.countryIso2 || "").toUpperCase(),
        maxDeliveryPriceEur: toNumber(item.maxDeliveryPriceEur, 0),
        maxFreeAfterDays: normalizeMaxFreeAfterDays(item.maxFreeAfterDays),
        isActive: item.isActive !== false,
        sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : 100 + index,
        kind,
        individualBookingEnabled: item.individualBookingEnabled === true,
        createdAt: String(item.createdAt || new Date().toISOString()),
        updatedAt: String(item.updatedAt || new Date().toISOString()),
      };
    });
}

async function writeFileStore(rows: StoredDeliveryLocation[]) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(rows, null, 2), "utf8");
  clearDeliveryLocationsCache();
  revalidatePublishedContent();
}

export function clearDeliveryLocationsCache() {
  deliveryLocationsCache.clear();
  deliveryLocationsInflight = null;
  searchAirportsCache.clear();
}

export function clearSearchAirportsCache() {
  clearDeliveryLocationsCache();
  revalidatePublicData();
}

/** Countries that currently have approved partners (via partner airport locations). */
export async function getPartnerOperatingCountryIso2s(): Promise<string[]> {
  try {
    const rows = await prisma.partnerAirport.findMany({
      where: { partner: { status: "APPROVED" } },
      select: {
        airport: { select: { city: { select: { country: { select: { iso2: true } } } } } },
      },
    });
    const set = new Set(rows.map((r) => r.airport.city.country.iso2.toUpperCase()));
    try {
      const partners = await prisma.partner.findMany({
        where: { status: "APPROVED" },
        select: { operatingCountryIso2s: true },
      });
      for (const partner of partners) {
        for (const iso2 of parseIso2List(partner.operatingCountryIso2s)) set.add(iso2);
      }
    } catch {
      /* keep airport-derived countries */
    }
    if (set.size === 0) set.add("GE");
    return [...set].sort();
  } catch {
    return ["GE"];
  }
}

/** Airports available to configure as delivery points (partner countries + hubs). */
export async function listConfigurableAirports() {
  const countryIso2s = await getPartnerOperatingCountryIso2s();
  const configured = await listDeliveryLocations();
  const configuredAirportIds = new Set(configured.map((c) => c.airportId));
  const configuredIatas = new Set(configured.map((c) => c.iata));

  try {
    const airports = await prisma.airport.findMany({
      where: {
        isActive: true,
        OR: [
          { isHub: true },
          { city: { country: { iso2: { in: countryIso2s } } } },
        ],
      },
      include: {
        city: { include: { country: true } },
        deliveryLocation: true,
      },
      orderBy: [{ isHub: "desc" }, { sortOrder: "asc" }, { iata: "asc" }],
    });
    return airports.map((a) => ({
      id: a.id,
      iata: a.iata,
      label: airportLabel(a.iata, a.name, a.city.name),
      country: localizeJsonName(a.city.country.name, a.city.country.iso2),
      countryIso2: a.city.country.iso2,
      isHub: a.isHub,
      alreadyConfigured: Boolean(a.deliveryLocation) || configuredAirportIds.has(a.id) || configuredIatas.has(a.iata),
      deliveryLocationId: a.deliveryLocation?.id ?? null,
    }));
  } catch {
    return CATALOG_AIRPORTS.filter(
      (a) => a.isHub || countryIso2s.includes(a.countryIso2),
    ).map((a) => ({
      id: a.iata,
      iata: a.iata,
      label: `${a.name.en} (${a.iata})`,
      country: a.countryName.en,
      countryIso2: a.countryIso2,
      isHub: a.isHub,
      alreadyConfigured: configuredIatas.has(a.iata) || configuredAirportIds.has(a.iata),
      deliveryLocationId: configured.find((c) => c.iata === a.iata)?.id ?? null,
    }));
  }
}

function enrichLocationView(loc: DeliveryLocationView): DeliveryLocationView {
  const code = normalizeLocationCode(loc.iata || loc.airportId || "");
  const place = code ? findSearchPlace(code) : undefined;
  const catalog = code ? CATALOG_AIRPORTS.find((a) => a.iata === code) : undefined;
  const countryIso2 = String(
    loc.countryIso2 || place?.countryIso2 || catalog?.countryIso2 || "",
  ).toUpperCase();
  const kind = loc.kind ?? place?.kind ?? (isCityLocationCode(code) ? "city" : "airport");
  const cityName =
    String(loc.cityName || "").trim() ||
    place?.cityName ||
    catalog?.cityName.en ||
    (kind === "city" ? place?.name || loc.label : "") ||
    "";
  return {
    ...loc,
    iata: code || loc.iata,
    airportId: loc.airportId || code,
    label: place?.label || loc.label || code,
    country:
      loc.country ||
      (countryIso2 ? worldCountryName(countryIso2) : "") ||
      catalog?.countryName.en ||
      "",
    countryIso2,
    kind,
    cityName: cityName || undefined,
    individualBookingEnabled: loc.individualBookingEnabled === true,
    maxFreeAfterDays: normalizeMaxFreeAfterDays(loc.maxFreeAfterDays),
  };
}

async function loadAllDeliveryLocations(): Promise<DeliveryLocationView[]> {
  const { isDbCircuitOpen } = await import("@/lib/prisma");
  if (isDbCircuitOpen()) {
    try {
      const fileRows = await readFileStore();
      return fileRows.map(({ createdAt: _c, updatedAt: _u, ...view }) => enrichLocationView(view));
    } catch {
      return [];
    }
  }

  try {
    const rows = await prisma.deliveryLocation.findMany({
      include: {
        airport: { include: { city: { include: { country: true } } } },
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });

    if (rows.length === 0) {
      const fileRows = await readFileStore();
      return fileRows.map(({ createdAt: _c, updatedAt: _u, ...view }) => enrichLocationView(view));
    }

    const fileRows = await readFileStore().catch(() => [] as Awaited<ReturnType<typeof readFileStore>>);
    const fileByIata = new Map(
      fileRows.map((row) => [normalizeLocationCode(row.iata).toUpperCase(), row] as const),
    );

    const mapped = rows.map((row) => {
      const iata = normalizeLocationCode(row.airport.iata);
      const fromFile = fileByIata.get(iata.toUpperCase());
      return enrichLocationView({
        id: row.id,
        airportId: row.airportId,
        iata,
        label: airportLabel(row.airport.iata, row.airport.name, row.airport.city.name),
        country: localizeJsonName(row.airport.city.country.name, row.airport.city.country.iso2),
        countryIso2: row.airport.city.country.iso2 || fromFile?.countryIso2 || "",
        maxDeliveryPriceEur: toNumber(row.maxDeliveryPriceEur),
        isActive: row.isActive,
        sortOrder: row.sortOrder,
        kind: fromFile?.kind,
        cityName: localizeJsonName(row.airport.city.name, "") || fromFile?.cityName,
        individualBookingEnabled: fromFile?.individualBookingEnabled === true,
        maxFreeAfterDays: normalizeMaxFreeAfterDays(fromFile?.maxFreeAfterDays),
      });
    });

    const seenIatas = new Set(mapped.map((m) => m.iata.toUpperCase()));
    const extras = fileRows.filter((row) => {
      const iata = normalizeLocationCode(row.iata).toUpperCase();
      if (!iata || seenIatas.has(iata)) return false;
      seenIatas.add(iata);
      return true;
    });
    const extraViews = extras.map(({ createdAt: _c, updatedAt: _u, ...view }) => enrichLocationView(view));
    // Read-only hot path — do not rewrite .data on every homepage/search load.
    return [...mapped, ...extraViews];
  } catch (error) {
    if (isDbOfflineError(error)) {
      const { markDbCircuitOpen } = await import("@/lib/prisma");
      markDbCircuitOpen("delivery-locations", error);
    } else {
      console.warn("[delivery-locations] list DB error, using file store:", error);
    }
    const fileRows = await readFileStore();
    return fileRows.map(({ createdAt: _c, updatedAt: _u, ...view }) => enrichLocationView(view));
  }
}

/**
 * Global delivery locations for admin, every partner, and homepage search.
 * Prefers Postgres; falls back to `.data/delivery-locations.json` when DB is offline.
 * Cached 60s and coalesced across concurrent callers (homepage + /cars fan-out).
 */
export async function listDeliveryLocations(opts?: {
  activeOnly?: boolean;
}): Promise<DeliveryLocationView[]> {
  const cached = deliveryLocationsCache.get();
  if (cached) {
    return opts?.activeOnly ? cached.filter((x) => x.isActive) : cached;
  }
  if (!deliveryLocationsInflight) {
    deliveryLocationsInflight = loadAllDeliveryLocations()
      .then((rows) => {
        deliveryLocationsCache.set(rows);
        return rows;
      })
      .finally(() => {
        deliveryLocationsInflight = null;
      });
  }
  try {
    const rows = await deliveryLocationsInflight;
    return opts?.activeOnly ? rows.filter((x) => x.isActive) : rows;
  } catch {
    const stale = deliveryLocationsCache.peek() ?? [];
    return opts?.activeOnly ? stale.filter((x) => x.isActive) : stale;
  }
}

export async function createDeliveryLocation(input: {
  airportId: string;
  maxDeliveryPriceEur: number;
  isActive?: boolean;
  sortOrder?: number;
}): Promise<DeliveryLocationView> {
  const maxDeliveryPriceEur = Math.max(0, Number(input.maxDeliveryPriceEur));
  const isActive = input.isActive ?? true;
  const sortOrder = input.sortOrder ?? 100;

  /** A saved row for this place already exists: switch it on if asked, never off. */
  const reuseExisting = async (id: string, currentlyActive: boolean): Promise<DeliveryLocationView> => {
    if (isActive && !currentlyActive) {
      const updated = await updateDeliveryLocation(id, { isActive: true });
      if (updated) return updated;
    }
    const all = await listDeliveryLocations({ activeOnly: false });
    const found = all.find((l) => l.id === id);
    if (!found) throw new Error("This airport is already configured");
    return found;
  };

  const createInFile = async (): Promise<DeliveryLocationView> => {
    const place = findSearchPlace(input.airportId);
    const iata = place?.code ?? normalizeLocationCode(input.airportId);
    const outcome = await mutateFileStore<
      { existing: StoredDeliveryLocation; created?: never } | { created: StoredDeliveryLocation; existing?: never }
    >((fileRows) => {
      const existingRow = fileRows.find(
        (r) => normalizeLocationCode(r.iata) === iata || r.airportId === input.airportId,
      );
      if (existingRow) return { rows: null, result: { existing: existingRow } };

      const now = new Date().toISOString();
      const view: StoredDeliveryLocation = {
        id: randomUUID(),
        airportId: input.airportId,
        iata,
        label: place?.label ?? (CATALOG_AIRPORTS.find((a) => a.iata === iata)
          ? `${CATALOG_AIRPORTS.find((a) => a.iata === iata)!.name.en} (${iata})`
          : iata),
        country: place ? worldCountryName(place.countryIso2) : CATALOG_AIRPORTS.find((a) => a.iata === iata)?.countryName.en ?? "",
        countryIso2: place?.countryIso2 ?? CATALOG_AIRPORTS.find((a) => a.iata === iata)?.countryIso2 ?? "",
        maxDeliveryPriceEur,
        isActive,
        sortOrder,
        kind: place?.kind ?? (isCityLocationCode(iata) ? "city" : "airport"),
        individualBookingEnabled: false,
        createdAt: now,
        updatedAt: now,
      };
      return { rows: [...fileRows, view], result: { created: view } };
    });
    if (outcome.existing) return reuseExisting(outcome.existing.id, outcome.existing.isActive);
    const { createdAt: _c, updatedAt: _u, ...publicView } = outcome.created;
    return publicView;
  };

  if (isCityLocationCode(input.airportId) || findSearchPlace(input.airportId)?.kind === "city") {
    return createInFile();
  }

  let view: DeliveryLocationView;
  let fileTwin: StoredDeliveryLocation | undefined;
  try {
    const findAirport = (key: string) =>
      prisma.airport.findFirst({
        where: { OR: [{ id: key }, { iata: key.toUpperCase() }], isActive: true },
        include: { city: { include: { country: true } } },
      });
    let airport = await findAirport(input.airportId);
    if (!airport) {
      // Airports of a country nobody used yet: add the catalog airport so listings can store delivery prices.
      const iata = findSearchPlace(input.airportId)?.iata ?? normalizeLocationCode(input.airportId);
      const { ensureAirportsByIata } = await import("@/lib/server/partner-airports");
      const [made] = await ensureAirportsByIata([iata]);
      airport = made ? await findAirport(made.id) : null;
    }
    if (!airport) return createInFile();

    const existing = await prisma.deliveryLocation.findUnique({
      where: { airportId: airport.id },
    });
    if (existing) return reuseExisting(existing.id, existing.isActive);

    // A file-only row for this airport keeps its id, so partner settings and listings stay linked.
    const iataKey = normalizeLocationCode(airport.iata);
    fileTwin = (await readFileStore().catch(() => [] as StoredDeliveryLocation[])).find(
      (r) => normalizeLocationCode(r.iata) === iataKey,
    );

    const row = await prisma.deliveryLocation.create({
      data: {
        ...(fileTwin ? { id: fileTwin.id } : {}),
        airportId: airport.id,
        maxDeliveryPriceEur: fileTwin ? Math.max(0, Number(fileTwin.maxDeliveryPriceEur) || 0) : maxDeliveryPriceEur,
        isActive: isActive || fileTwin?.isActive === true,
        sortOrder: fileTwin?.sortOrder ?? sortOrder,
      },
      include: { airport: { include: { city: { include: { country: true } } } } },
    });

    view = {
      id: row.id,
      airportId: row.airportId,
      iata: row.airport.iata,
      label: airportLabel(row.airport.iata, row.airport.name, row.airport.city.name),
      country: localizeJsonName(row.airport.city.country.name, row.airport.city.country.iso2),
      countryIso2: row.airport.city.country.iso2,
      maxDeliveryPriceEur: toNumber(row.maxDeliveryPriceEur),
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes("already configured")) {
      throw error;
    }
    console.warn("[delivery-locations] create via file store:", error);
    return createInFile();
  }

  // The database row is saved; a failed mirror must not create a second row.
  const created = view;
  const twin = fileTwin;
  try {
    await mutateFileStore((fileRows) => {
      const now = new Date().toISOString();
      return {
        rows: [
          ...fileRows.filter((r) => r.airportId !== created.airportId && r.iata !== created.iata),
          { ...twin, ...created, createdAt: twin?.createdAt || now, updatedAt: now },
        ],
        result: undefined,
      };
    });
  } catch (error) {
    console.warn("[delivery-locations] create mirror skipped:", error);
  }
  return created;
}

function nextMaxFreeAfterDays(
  input: { maxFreeAfterDays?: number | null },
  prev: { maxFreeAfterDays?: number | null } | undefined,
): number | null {
  if (input.maxFreeAfterDays !== undefined) return normalizeMaxFreeAfterDays(input.maxFreeAfterDays);
  return normalizeMaxFreeAfterDays(prev?.maxFreeAfterDays);
}

export async function updateDeliveryLocation(
  id: string,
  input: {
    maxDeliveryPriceEur?: number;
    isActive?: boolean;
    sortOrder?: number;
    individualBookingEnabled?: boolean;
    maxFreeAfterDays?: number | null;
  },
): Promise<DeliveryLocationView | null> {
  // Partner prices are never rewritten when the price limit changes: the limit is
  // applied when fees are shown/charged, so raising it again restores partner prices.
  const clampPartners = async (maxFreeAfterDays: number | null) => {
    if (input.maxFreeAfterDays === undefined || maxFreeAfterDays == null) return;
    const { clampAllPartnerFreeAfterDays } = await import("@/lib/server/partner-delivery-prefs-store");
    await clampAllPartnerFreeAfterDays(id, maxFreeAfterDays);
  };

  const patchFile = async (): Promise<DeliveryLocationView | null> => {
    const next = await mutateFileStore((fileRows) => {
      const idx = fileRows.findIndex((r) => r.id === id);
      if (idx < 0) return { rows: null, result: null };
      const current = fileRows[idx];
      const updated: StoredDeliveryLocation = {
        ...current,
        maxDeliveryPriceEur:
          input.maxDeliveryPriceEur != null
            ? Math.max(0, Number(input.maxDeliveryPriceEur))
            : current.maxDeliveryPriceEur,
        maxFreeAfterDays: nextMaxFreeAfterDays(input, current),
        isActive: input.isActive ?? current.isActive,
        sortOrder: input.sortOrder ?? current.sortOrder,
        individualBookingEnabled:
          input.individualBookingEnabled != null
            ? input.individualBookingEnabled
            : current.individualBookingEnabled === true,
        updatedAt: new Date().toISOString(),
      };
      const rows = [...fileRows];
      rows[idx] = updated;
      return { rows, result: updated };
    });
    if (!next) return null;
    await clampPartners(next.maxFreeAfterDays ?? null);
    const { createdAt: _c, updatedAt: _u, ...view } = next;
    return enrichLocationView(view);
  };

  const data: {
    maxDeliveryPriceEur?: number;
    isActive?: boolean;
    sortOrder?: number;
  } = {};
  if (input.maxDeliveryPriceEur != null) data.maxDeliveryPriceEur = Math.max(0, Number(input.maxDeliveryPriceEur));
  if (input.isActive != null) data.isActive = input.isActive;
  if (input.sortOrder != null) data.sortOrder = input.sortOrder;

  let row;
  try {
    row = await prisma.deliveryLocation.update({
      where: { id },
      data,
      include: { airport: { include: { city: { include: { country: true } } } } },
    });
  } catch (error) {
    console.warn("[delivery-locations] update via file store:", error);
    return patchFile();
  }

  const view = await mutateFileStore((fileRows) => {
    const prev = fileRows.find((r) => r.id === id);
    const now = new Date().toISOString();
    const saved: DeliveryLocationView = enrichLocationView({
      id: row.id,
      airportId: row.airportId,
      iata: row.airport.iata,
      label: airportLabel(row.airport.iata, row.airport.name, row.airport.city.name),
      country: localizeJsonName(row.airport.city.country.name, row.airport.city.country.iso2),
      countryIso2: row.airport.city.country.iso2,
      maxDeliveryPriceEur: toNumber(row.maxDeliveryPriceEur),
      maxFreeAfterDays: nextMaxFreeAfterDays(input, prev),
      isActive: row.isActive,
      sortOrder: row.sortOrder,
      kind: prev?.kind,
      individualBookingEnabled:
        input.individualBookingEnabled != null
          ? input.individualBookingEnabled
          : prev?.individualBookingEnabled === true,
    });
    return {
      rows: [...fileRows.filter((r) => r.id !== id), { ...saved, createdAt: prev?.createdAt || now, updatedAt: now }],
      result: saved,
    };
  });
  await clampPartners(view.maxFreeAfterDays ?? null);
  return view;
}

export async function deleteDeliveryLocation(id: string): Promise<boolean> {
  try {
    await prisma.deliveryLocation.delete({ where: { id } });
  } catch (error) {
    console.warn("[delivery-locations] delete DB path:", error);
  }
  await mutateFileStore((fileRows) => {
    const next = fileRows.filter((r) => r.id !== id);
    return { rows: next.length === fileRows.length ? null : next, result: undefined };
  });
  return true;
}

const DEFAULT_PARTNER_DELIVERY_MAX_EUR = DEFAULT_DELIVERY_MAX_EUR;

/**
 * Upsert a delivery location for an airport id (no partner-country gate).
 * Used so partners can mark Delivery on their registered airports.
 */
export async function ensureDeliveryLocationForAirport(
  airportId: string,
  maxDeliveryPriceEur = DEFAULT_PARTNER_DELIVERY_MAX_EUR,
): Promise<DeliveryLocationView | null> {
  try {
    const airport = await prisma.airport.findFirst({
      where: {
        OR: [{ id: airportId }, { iata: airportId.toUpperCase() }],
        isActive: true,
      },
      include: { city: { include: { country: true } }, deliveryLocation: true },
    });
    if (!airport) return null;

    if (airport.deliveryLocation) {
      return {
        id: airport.deliveryLocation.id,
        airportId: airport.id,
        iata: airport.iata,
        label: airportLabel(airport.iata, airport.name, airport.city.name),
        country: localizeJsonName(airport.city.country.name, airport.city.country.iso2),
        countryIso2: airport.city.country.iso2,
        maxDeliveryPriceEur: toNumber(airport.deliveryLocation.maxDeliveryPriceEur),
        isActive: airport.deliveryLocation.isActive,
        sortOrder: airport.deliveryLocation.sortOrder,
      };
    }

    const row = await prisma.deliveryLocation.create({
      data: {
        airportId: airport.id,
        maxDeliveryPriceEur: Math.max(0, maxDeliveryPriceEur),
        isActive: true,
        sortOrder: 100,
      },
      include: { airport: { include: { city: { include: { country: true } } } } },
    });

    return {
      id: row.id,
      airportId: row.airportId,
      iata: row.airport.iata,
      label: airportLabel(row.airport.iata, row.airport.name, row.airport.city.name),
      country: localizeJsonName(row.airport.city.country.name, row.airport.city.country.iso2),
      countryIso2: row.airport.city.country.iso2,
      maxDeliveryPriceEur: toNumber(row.maxDeliveryPriceEur),
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    };
  } catch (error) {
    console.warn("[delivery-locations] ensureDeliveryLocationForAirport:", error);
    const all = await listDeliveryLocations({ activeOnly: false });
    return all.find((d) => d.airportId === airportId || d.iata === airportId.toUpperCase()) ?? null;
  }
}

export async function ensureDeliveryLocationByCode(
  codeRaw: string,
  opts?: { isActive?: boolean },
): Promise<DeliveryLocationView | null> {
  const raw = String(codeRaw || "").trim();
  if (!raw) return null;

  const all = await listDeliveryLocations({ activeOnly: false });
  const byId = all.find((l) => l.id === raw);
  if (byId) return byId;

  const code = normalizeLocationCode(raw);
  const byCode = all.find(
    (l) => locationCodesEqual(l.iata, code) || locationCodesEqual(l.airportId, code),
  );
  if (byCode) return byCode;

  const place = findSearchPlace(code);
  if (!place && !CATALOG_AIRPORTS.some((a) => a.iata === code)) {
    return null;
  }

  try {
    return await createDeliveryLocation({
      airportId: code,
      maxDeliveryPriceEur: DEFAULT_PARTNER_DELIVERY_MAX_EUR,
      // Partner requests stay off homepage search until admin activates the location.
      isActive: opts?.isActive ?? false,
    });
  } catch (error) {
    if (error instanceof Error && /already configured/i.test(error.message)) {
      const again = await listDeliveryLocations({ activeOnly: false });
      return (
        again.find(
          (l) => locationCodesEqual(l.iata, code) || locationCodesEqual(l.airportId, code) || l.id === raw,
        ) ?? null
      );
    }
    console.warn("[delivery-locations] ensureDeliveryLocationByCode:", error);
    return null;
  }
}

/** Resolve partner-selected location ids or place codes to stable DeliveryLocation ids. */
export async function resolvePartnerDeliveryLocationIds(rawIds: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const raw of rawIds) {
    const loc = await ensureDeliveryLocationByCode(raw, { isActive: false });
    if (loc?.id) out.push(loc.id);
  }
  return [...new Set(out)];
}

/**
 * Saved location ids that still belong to one of the operating countries.
 * Ids whose country cannot be resolved are kept, so a catalog read problem never drops data.
 */
export async function keepLocationIdsForCountries(ids: string[], countryIso2s: string[]): Promise<string[]> {
  const countries = new Set(countryIso2s.map((c) => c.toUpperCase()));
  const unique = [...new Set(ids.map((id) => String(id || "").trim()).filter(Boolean))];
  if (!unique.length || !countries.size) return unique;
  let all: DeliveryLocationView[] = [];
  try {
    all = await listDeliveryLocations({ activeOnly: false });
  } catch {
    return unique;
  }
  return unique.filter((id) => {
    const loc =
      all.find((l) => l.id === id) ||
      all.find((l) => locationCodesEqual(l.iata, id) || locationCodesEqual(l.airportId, id));
    const iso = (loc?.countryIso2 || findSearchPlace(id)?.countryIso2 || "").toUpperCase();
    return !iso || countries.has(iso);
  });
}

/** After admin confirms a partner's operating places, enable them for homepage search. */
export async function activatePartnerApprovedDeliveryLocations(rawIds: string[]): Promise<string[]> {
  const ids = await resolvePartnerDeliveryLocationIds(rawIds);
  for (const id of ids) {
    try {
      const all = await listDeliveryLocations({ activeOnly: false });
      const loc = all.find((l) => l.id === id);
      if (loc && !loc.isActive) {
        await updateDeliveryLocation(id, { isActive: true });
      }
    } catch (error) {
      console.warn("[delivery-locations] activatePartnerApprovedDeliveryLocations", id, error);
    }
  }
  clearSearchAirportsCache();
  return ids;
}

/** Place codes listed by approved partners, expanded to location ids and IATA codes. */
async function approvedPartnerPlaceCodes(exceptPartnerId?: string): Promise<Set<string>> {
  const set = new Set<string>();
  const add = (raw: string) => {
    const code = normalizeLocationCode(raw || "");
    if (code) set.add(code.toUpperCase());
  };

  try {
    const partners = await prisma.partner.findMany({
      where: { status: { in: ["APPROVED", "PENDING_REMODERATION"] } },
      select: { id: true, companySettings: true },
    });
    const { parseCompanySettings } = await import("@/lib/partners/company-settings");
    for (const partner of partners) {
      if (exceptPartnerId && partner.id === exceptPartnerId) continue;
      for (const id of parseCompanySettings(partner.companySettings).deliveryLocationIds || []) add(id);
    }
  } catch {
    /* file partners below */
  }

  try {
    const { listFilePartnerApplications } = await import("@/lib/server/partner-applications-store");
    const { readCompanySettingsFile } = await import("@/lib/server/partner-company-settings-store");
    const files = await listFilePartnerApplications();
    for (const partner of files) {
      if (partner.status !== "APPROVED") continue;
      if (exceptPartnerId && partner.id === exceptPartnerId) continue;
      const settings = await readCompanySettingsFile(partner.id);
      for (const id of settings?.deliveryLocationIds || []) add(id);
    }
  } catch {
    /* ignore */
  }

  const all = await listDeliveryLocations({ activeOnly: false });
  const extra: string[] = [];
  for (const loc of all) {
    const keys = [loc.id, loc.iata, loc.airportId]
      .map((value) => normalizeLocationCode(value || "").toUpperCase())
      .filter(Boolean);
    if (!keys.some((key) => set.has(key))) continue;
    extra.push(...keys);
  }
  for (const key of extra) set.add(key);
  return set;
}

/**
 * Turn off pickup places that belonged only to this partner.
 * Places still used by another approved partner, or by a live car, stay in search.
 */
export async function retireUnusedPartnerPlaces(partnerId: string, listed: string[]) {
  const kept = await approvedPartnerPlaceCodes(partnerId);
  const all = await listDeliveryLocations({ activeOnly: false });
  const carCodes = await codesOfferingCarPickup(all);
  for (const raw of listed) {
    const code = normalizeLocationCode(raw || "").toUpperCase();
    if (!code || kept.has(code) || carCodes.has(code)) continue;
    const loc = all.find((row) =>
      [row.id, row.iata, row.airportId].some(
        (value) => normalizeLocationCode(value || "").toUpperCase() === code,
      ),
    );
    if (!loc?.isActive) continue;
    if (locationOffersPickup(loc, kept) || locationOffersPickup(loc, carCodes)) continue;
    try {
      await updateDeliveryLocation(loc.id, { isActive: false });
    } catch (error) {
      console.warn("[delivery-locations] retireUnusedPartnerPlaces", loc.id, error);
    }
  }
  clearSearchAirportsCache();
}

export async function readPartnerDeliverySettings(partnerId: string): Promise<{
  deliveryCountryIso2s: string[];
  deliveryLocationIds: string[];
}> {
  const { resolveCompanySettings, readCompanySettingsFile } = await import(
    "@/lib/server/partner-company-settings-store"
  );
  const { prisma } = await import("@/lib/prisma");
  const { LOCAL_PARTNER_ID, loadLocalPartner } = await import("@/lib/auth/local-partner-store");

  let deliveryCountryIso2s: string[] = [];
  let deliveryLocationIds: string[] = [];

  try {
    const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (partner) {
      const settings = await resolveCompanySettings(partner);
      deliveryCountryIso2s = settings.deliveryCountryIso2s || [];
      deliveryLocationIds = settings.deliveryLocationIds || [];
      if (!deliveryCountryIso2s.length) {
        const fromDb = parseIso2List(partner.operatingCountryIso2s);
        if (fromDb.length) deliveryCountryIso2s = fromDb;
      }
    }
  } catch {
    /* db offline — fall through to file */
  }

  if (!deliveryLocationIds.length || !deliveryCountryIso2s.length) {
    const file = await readCompanySettingsFile(partnerId);
    if (file) {
      if (!deliveryLocationIds.length) deliveryLocationIds = file.deliveryLocationIds || [];
      if (!deliveryCountryIso2s.length) deliveryCountryIso2s = file.deliveryCountryIso2s || [];
    }
  }

  // Local partner alias: settings are often stored under LOCAL_PARTNER_ID
  if ((!deliveryLocationIds.length || !deliveryCountryIso2s.length) && partnerId !== LOCAL_PARTNER_ID) {
    const local = loadLocalPartner();
    if (local && (partnerId === local.id || partnerId === local.email)) {
      const file = await readCompanySettingsFile(LOCAL_PARTNER_ID);
      if (file) {
        if (!deliveryLocationIds.length) deliveryLocationIds = file.deliveryLocationIds || [];
        if (!deliveryCountryIso2s.length) deliveryCountryIso2s = file.deliveryCountryIso2s || [];
      }
    }
  }

  return {
    deliveryCountryIso2s: [...new Set(deliveryCountryIso2s.map((c) => c.toUpperCase()).filter(Boolean))],
    deliveryLocationIds: [...new Set(deliveryLocationIds.map((id) => String(id || "").trim()).filter(Boolean))],
  };
}

/**
 * Delivery locations for create-car / pick-up options = partner Delivery page ON
 * locations only (prefs.enabled). Falls back to companySettings.deliveryLocationIds
 * when a location has no pref row yet (legacy personal-info selection).
 */
export async function listPartnerScopedDeliveryLocations(
  partnerId: string,
): Promise<DeliveryLocationView[]> {
  const { locations, selectedIds } = await listPartnerCountryDeliveryLocations(partnerId);
  if (!locations.length) return [];

  let prefs: Array<{ deliveryLocationId: string; enabled: boolean }> = [];
  try {
    const { readPartnerDeliveryPrefs } = await import("@/lib/server/partner-delivery-prefs-store");
    prefs = await readPartnerDeliveryPrefs(partnerId);
  } catch {
    prefs = [];
  }
  const prefById = new Map(prefs.map((p) => [p.deliveryLocationId, p]));
  const selected = new Set(selectedIds);

  return locations
    .filter((loc) => {
      if (!loc.isActive) return false;
      const pref = prefById.get(loc.id);
      // Explicit OFF on Delivery page → hide from car form.
      if (pref) return pref.enabled !== false;
      // No pref yet: only show if still listed as selected (legacy / synced ON ids).
      return selected.has(loc.id);
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.iata.localeCompare(b.iata));
}

/**
 * All active delivery catalog locations in the partner's operating countries,
 * plus any of their currently selected location ids (so legacy picks stay visible).
 */
export async function listPartnerCountryDeliveryLocations(
  partnerId: string,
): Promise<{ countries: string[]; locations: DeliveryLocationView[]; selectedIds: string[] }> {
  const { deliveryCountryIso2s, deliveryLocationIds } = await readPartnerDeliverySettings(partnerId);
  const countries = deliveryCountryIso2s;
  const all = await listDeliveryLocations({ activeOnly: false });
  const byIata = new Map(all.map((d) => [normalizeLocationCode(d.iata).toUpperCase(), d]));
  const byId = new Map(all.map((d) => [d.id, d]));
  const countrySet = new Set(countries);
  const result = new Map<string, DeliveryLocationView>();

  for (const loc of all) {
    if (!loc.isActive) continue;
    const iso = (loc.countryIso2 || "").toUpperCase();
    if (countrySet.size && iso && countrySet.has(iso)) {
      result.set(loc.id, loc);
    }
  }

  // Keep partner-selected places visible even if catalog row is temporarily inactive.
  for (const raw of deliveryLocationIds) {
    const existing = byId.get(raw) || byIata.get(normalizeLocationCode(raw).toUpperCase());
    if (existing) result.set(existing.id, existing);
  }

  const locations = [...result.values()].sort(
    (a, b) =>
      (a.countryIso2 || "").localeCompare(b.countryIso2 || "") ||
      a.sortOrder - b.sortOrder ||
      a.iata.localeCompare(b.iata),
  );

  const selectedIds = deliveryLocationIds
    .map((raw) => {
      const existing = byId.get(raw) || byIata.get(normalizeLocationCode(raw).toUpperCase());
      return existing?.id || "";
    })
    .filter(Boolean);

  return { countries, locations, selectedIds: [...new Set(selectedIds)] };
}

/** Persist which delivery locations are ON for the partner (search + listings). */
export async function syncPartnerEnabledDeliveryLocationIds(
  partnerId: string,
  enabledLocationIds: string[],
  opts?: { publish?: boolean },
): Promise<string[]> {
  const { resolveCompanySettings, readCompanySettingsFile, writeCompanySettingsFile } = await import(
    "@/lib/server/partner-company-settings-store"
  );
  const { parseCompanySettings } = await import("@/lib/partners/company-settings");
  const { prisma } = await import("@/lib/prisma");

  const uniqueIds = [...new Set(enabledLocationIds.map((id) => String(id || "").trim()).filter(Boolean))];
  const shouldPublish = opts?.publish !== false;

  let current = null as Awaited<ReturnType<typeof resolveCompanySettings>> | null;
  try {
    const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (partner) current = await resolveCompanySettings(partner);
  } catch {
    /* file */
  }
  if (!current) {
    current = (await readCompanySettingsFile(partnerId)) || parseCompanySettings({});
  }

  const next = parseCompanySettings({
    ...current,
    deliveryLocationIds: uniqueIds,
  });

  try {
    await prisma.partner.update({
      where: { id: partnerId },
      data: {
        companySettings: next as object,
        operatingCountryIso2s: next.deliveryCountryIso2s,
      },
    });
  } catch (error) {
    console.warn("[delivery-locations] syncPartnerEnabledDeliveryLocationIds db", error);
  }
  await writeCompanySettingsFile(partnerId, next);

  if (shouldPublish) {
    try {
      const { publishPartnerSearchPlaces } = await import("@/lib/server/partner-search-coverage");
      await publishPartnerSearchPlaces(partnerId);
    } catch (error) {
      console.warn("[delivery-locations] publishPartnerSearchPlaces", error);
    }
  }

  return uniqueIds;
}

/**
 * Car delivery prices require a DeliveryLocation row. City places and other
 * file-only catalog ids are kept on the listing description, not in that table.
 * Returns null when the database could not be checked (caller should leave
 * existing prices untouched).
 */
export async function persistableCarDeliveryRows(
  rows: ResolvedDeliveryRow[],
  catalog: DeliveryLocationView[],
): Promise<ResolvedDeliveryRow[] | null> {
  if (!rows.length) return [];
  try {
    const ids = [...new Set(rows.map((row) => row.deliveryLocationId))];
    const existing = await prisma.deliveryLocation.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const ok = new Set(existing.map((row) => row.id));
    const iataToId = new Map<string, string>();
    const missingIatas = [
      ...new Set(
        rows
          .filter((row) => !ok.has(row.deliveryLocationId))
          .map((row) => catalog.find((loc) => loc.id === row.deliveryLocationId)?.iata || "")
          .map((iata) => iata.trim().toUpperCase())
          .filter((iata) => iata && !isCityLocationCode(iata)),
      ),
    ];
    if (missingIatas.length) {
      const byIata = await prisma.deliveryLocation.findMany({
        where: { airport: { iata: { in: missingIatas } } },
        select: { id: true, airport: { select: { iata: true } } },
      });
      for (const row of byIata) {
        const iata = row.airport?.iata?.trim().toUpperCase();
        if (iata) iataToId.set(iata, row.id);
      }
    }
    const seen = new Set<string>();
    const mapped: ResolvedDeliveryRow[] = [];
    for (const row of rows) {
      let id = row.deliveryLocationId;
      if (!ok.has(id)) {
        const iata = catalog.find((loc) => loc.id === id)?.iata?.trim().toUpperCase() || "";
        id = iata && !isCityLocationCode(iata) ? iataToId.get(iata) || "" : "";
      }
      if (!id || seen.has(id)) continue;
      seen.add(id);
      mapped.push({ ...row, deliveryLocationId: id });
    }
    return mapped;
  } catch (error) {
    console.warn("[delivery-locations] persistableCarDeliveryRows", error);
    return null;
  }
}

/** Location codes where an approved car can actually be picked up. */
async function codesOfferingCarPickup(locations: DeliveryLocationView[]): Promise<Set<string>> {
  const codes = new Set<string>();
  const add = (raw: string | null | undefined) => {
    const code = normalizeLocationCode(raw || "");
    if (code) codes.add(code.toUpperCase());
  };
  const byId = new Map(locations.map((loc) => [loc.id, loc]));

  try {
    const rows = await prisma.carDeliveryPrice.findMany({
      where: {
        car: {
          ...publicListingStatusWhere,
          partner: publicPartnerWhere,
        },
      },
      select: {
        deliveryLocationId: true,
        deliveryLocation: { select: { airport: { select: { iata: true } } } },
      },
    });
    for (const row of rows) {
      add(row.deliveryLocation?.airport?.iata);
      const loc = byId.get(row.deliveryLocationId);
      add(loc?.iata);
      add(loc?.airportId);
      add(row.deliveryLocationId);
    }
  } catch {
    /* file listings can still mark a place as bookable */
  }

  try {
    const { isPublicFileCar, listFileCars } = await import("@/lib/server/partner-cars-store");
    const cars = await listFileCars();
    for (const car of cars) {
      if (!isPublicFileCar(car)) continue;
      for (const price of car.deliveryPrices || []) {
        const loc = byId.get(price.deliveryLocationId);
        add(loc?.iata);
        add(loc?.airportId);
        add(price.deliveryLocationId);
      }
    }
  } catch {
    /* ignore */
  }

  return codes;
}

function locationOffersPickup(loc: DeliveryLocationView, pickupCodes: Set<string>) {
  return [loc.iata, loc.airportId, loc.id].some((raw) => {
    const code = normalizeLocationCode(raw || "");
    return Boolean(code && pickupCodes.has(code.toUpperCase()));
  });
}

/**
 * Places customers may see: the admin has activated it, an approved partner has
 * it in their personal info, and one of that partner's live listings has it
 * checked. A place that is only in personal info stays private to the partner.
 */
export async function listSearchableDeliveryLocations(): Promise<DeliveryLocationView[]> {
  return (await searchableLocationsWithCarCounts()).map(({ loc }) => loc);
}

/** Searchable places with the number of live cars offered at each (always above 0). */
async function searchableLocationsWithCarCounts(): Promise<Array<{ loc: DeliveryLocationView; carCount: number }>> {
  const all = await listDeliveryLocations();
  const locations = all.filter((loc) => loc.isActive);
  if (!locations.length) return [];
  const { bookablePlaceCarCounts } = await import("@/lib/server/search-place-coverage");
  const counts = await bookablePlaceCarCounts(all);
  const carCountOf = (loc: DeliveryLocationView) =>
    Math.max(
      0,
      ...[loc.iata, loc.airportId, loc.id].map(
        (raw) => counts.get(normalizeLocationCode(raw || "").toUpperCase()) ?? 0,
      ),
    );
  return locations
    .map((loc) => ({ loc, carCount: carCountOf(loc) }))
    .filter((row) => row.carCount > 0);
}

export async function getSearchDeliveryAirports(): Promise<SearchAirportOption[]> {
  const hit = searchAirportsCache.get();
  if (hit) return hit;

  const rows = await searchableLocationsWithCarCounts();

  const toOption = (
    loc: {
      iata: string;
      label: string;
      country: string;
      countryIso2: string;
      kind?: "airport" | "city";
      individualBookingEnabled?: boolean;
    },
    carCount: number,
  ): SearchAirportOption => {
    const place = findSearchPlace(loc.iata);
    const iso2 =
      loc.countryIso2?.toUpperCase() ||
      place?.countryIso2 ||
      CATALOG_AIRPORTS.find((a) => a.iata === loc.iata)?.countryIso2.toUpperCase() ||
      "";
    const kind = loc.kind ?? place?.kind ?? (isCityLocationCode(loc.iata) ? "city" : "airport");
    return {
      iata: place?.code ?? loc.iata,
      label: place?.label || loc.label,
      country: loc.country || worldCountryName(iso2),
      countryIso2: iso2,
      isHub: true,
      kind,
      individualBookingEnabled: loc.individualBookingEnabled === true,
      carCount,
    };
  };

  const result = rows.map(({ loc, carCount }) => toOption(loc, carCount));

  searchAirportsCache.set(result);
  return result;
}
