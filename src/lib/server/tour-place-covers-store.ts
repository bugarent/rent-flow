import "server-only";

import { dedicatedLocationOptions } from "@/lib/tours/dedicated-catalog";
import {
  cleanTourCoverLocationId,
  cleanTourCoverUrl,
  type TourCoverPlace,
  type TourPlaceCoverMap,
} from "@/lib/tours/tour-place-covers";
import { readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import { ensureDataDir, resolveDataFile } from "@/lib/server/data-paths";
import { listCatalogTours } from "@/lib/server/tour-listings-store";

const FALLBACK_IMAGE = "/images/tours/tour-hike.webp";

async function storePath() {
  return resolveDataFile("admin", "tour-place-covers.json");
}

function parseStore(text: string | null): TourPlaceCoverMap {
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as { covers?: Record<string, unknown> };
    const covers: TourPlaceCoverMap = {};
    for (const [key, raw] of Object.entries(parsed.covers ?? {})) {
      const id = cleanTourCoverLocationId(key);
      const url = typeof raw === "string" ? cleanTourCoverUrl(raw) : cleanTourCoverUrl(String((raw as { url?: unknown })?.url || ""));
      if (id && url) covers[id] = url;
    }
    return covers;
  } catch {
    return {};
  }
}

export async function readTourPlaceCovers(): Promise<TourPlaceCoverMap> {
  try {
    return parseStore(await readFile(await storePath(), "utf8"));
  } catch {
    return {};
  }
}

async function writeCovers(change: (covers: TourPlaceCoverMap) => TourPlaceCoverMap): Promise<TourPlaceCoverMap> {
  const path = await storePath();
  return withStoreLock(path, async () => {
    const current = parseStore(await readFileForUpdate(path));
    const next = change({ ...current });
    await ensureDataDir("admin");
    await writeFile(path, JSON.stringify({ covers: next }, null, 2), "utf8");
    return next;
  });
}

export async function saveTourPlaceCover(locationId: string, url: string): Promise<TourPlaceCoverMap> {
  const id = cleanTourCoverLocationId(locationId);
  const clean = cleanTourCoverUrl(url);
  if (!id || !clean) throw new Error("Invalid cover");
  return writeCovers((covers) => ({ ...covers, [id]: clean }));
}

export async function removeTourPlaceCover(locationId: string): Promise<TourPlaceCoverMap> {
  const id = cleanTourCoverLocationId(locationId);
  if (!id) throw new Error("Invalid cover");
  return writeCovers((covers) => {
    const next = { ...covers };
    delete next[id];
    return next;
  });
}

/** Destination cards an admin can give a cover: the 22 places, then any other city that already has a tour. */
export async function listTourCoverPlaces(): Promise<TourCoverPlace[]> {
  const covers = await readTourPlaceCovers();
  let tours: Awaited<ReturnType<typeof listCatalogTours>> = [];
  try {
    tours = await listCatalogTours();
  } catch {
    tours = [];
  }
  const places: TourCoverPlace[] = [];
  const seen = new Set<string>();
  const push = (id: string, city: string, country: string) => {
    const key = cleanTourCoverLocationId(id);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const sample = tours.find((tour) => tour.locationId === key || tour.locationId === id);
    places.push({
      id: key,
      city: city || key,
      country: country || "",
      coverUrl: covers[key] || "",
      fallbackUrl: sample?.imageUrls[0] || FALLBACK_IMAGE,
    });
  };
  for (const loc of dedicatedLocationOptions()) push(loc.id, loc.city, loc.country);
  for (const tour of tours) push(tour.locationId, tour.locationName, tour.countryName);
  return places;
}
