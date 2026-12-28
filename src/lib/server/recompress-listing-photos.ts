import "server-only";

import { createHash } from "node:crypto";
import { readFile as readLocal, writeFile as writeLocal, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { prisma } from "@/lib/prisma";
import { dataRoot } from "@/lib/persistent-paths";
import { isStudioCoverUrl } from "@/lib/cars/studio-cover-url";
import { uploadImageToCloudinary } from "@/lib/server/cloudinary-upload";
import { readFileForUpdate, readHostedFile, withStoreLock } from "@/lib/server/durable-fs";
import { encodeListingPhoto } from "@/lib/server/listing-photo-encode";
import { tourListingPhoto } from "@/lib/tours/tour-card-src";

type Entry = { url: string; before: number; after: number };
type Mapping = Record<string, Entry | null>;

const MAP_FILE = join(process.cwd(), ".backups", "listing-photo-map.json");
const WORKERS = 6;

function listOf(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item ?? "")).filter(Boolean) : [];
}

function isConvertible(url: string) {
  if (!url || isStudioCoverUrl(url) || url.includes("/lp-")) return false;
  return (
    url.startsWith("/uploads/partner-cars/") ||
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/v\d+\/partner-cars\//.test(url)
  );
}

async function loadBytes(url: string): Promise<Buffer | null> {
  if (url.startsWith("/uploads/")) {
    const key = url.slice("/uploads/".length).split(/[?#]/)[0];
    try {
      return await readLocal(join(process.cwd(), ".backups", "_hosted-files", key));
    } catch {
      return (await readHostedFile(key))?.bytes ?? null;
    }
  }
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

async function convert(url: string): Promise<Entry | null> {
  const bytes = await loadBytes(url);
  if (!bytes?.length) throw new Error("photo could not be read");
  const encoded = await encodeListingPhoto(bytes);
  if (!encoded || encoded.bytes.length >= bytes.length) return null;
  const publicId = `lp-${createHash("sha1").update(url).digest("hex").slice(0, 20)}`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const uploaded = await uploadImageToCloudinary({
        bytes: encoded.bytes,
        folder: "partner-cars",
        publicId,
        overwrite: true,
      });
      return { url: uploaded.secureUrl, before: bytes.length, after: encoded.bytes.length };
    } catch (error) {
      if (attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
    }
  }
  return null;
}

async function readStore(key: string): Promise<Record<string, unknown> | null> {
  const raw = await readFileForUpdate(join(dataRoot(), key));
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
}

/** Rewrite one store only if nobody saved it in between. */
async function rewriteStore(key: string, change: (store: Record<string, unknown>) => boolean) {
  const path = join(dataRoot(), key);
  return withStoreLock(path, async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const raw = await readFileForUpdate(path);
      if (!raw) return false;
      const original = JSON.parse(raw) as Record<string, unknown>;
      const next = JSON.parse(raw) as Record<string, unknown>;
      if (!change(next)) return false;
      const updated = await prisma.$executeRaw`
        UPDATE "JsonStore" SET payload = ${JSON.stringify(next)}::jsonb, "updatedAt" = CURRENT_TIMESTAMP
        WHERE key = ${key} AND payload = ${JSON.stringify(original)}::jsonb`;
      if (updated === 1) {
        await writeLocal(path, JSON.stringify(next, null, 2), "utf8").catch(() => undefined);
        return true;
      }
    }
    throw new Error(`${key} kept changing; nothing was written`);
  });
}

type FileCar = { photos?: string[] };
type Snapshot = { photoUrls?: string[] };

/** Re-encode stored car and tour listing photos. Original files stay where they were. */
export async function recompressListingPhotos(opts: { limit?: number; apply?: boolean } = {}) {
  const [photos, tours, fileCars, snapshots] = await Promise.all([
    prisma.carPhoto.findMany({ select: { url: true } }),
    prisma.tourListing.findMany({ select: { id: true, imageUrls: true, published: true } }),
    readStore("partner-cars.json"),
    readStore("car-published-snapshots.json"),
  ]);

  const urls = new Set<string>(photos.map((p) => p.url));
  for (const car of (fileCars?.cars as FileCar[] | undefined) ?? []) listOf(car.photos).forEach((u) => urls.add(u));
  for (const snap of Object.values((snapshots ?? {}) as Record<string, Snapshot>)) {
    listOf(snap?.photoUrls).forEach((u) => urls.add(u));
  }
  for (const tour of tours) {
    listOf(tour.imageUrls).forEach((u) => urls.add(u));
    listOf((tour.published as { imageUrls?: unknown } | null)?.imageUrls).forEach((u) => urls.add(u));
  }

  let mapping: Mapping = {};
  try {
    mapping = JSON.parse(await readLocal(MAP_FILE, "utf8")) as Mapping;
  } catch {
    await mkdir(dirname(MAP_FILE), { recursive: true });
  }

  const pending = [...urls].filter((u) => isConvertible(u) && !(u in mapping)).slice(0, opts.limit ?? Infinity);
  let failed = 0;
  let done = 0;
  const queue = [...pending];
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        try {
          mapping[url] = await convert(url);
        } catch (error) {
          failed += 1;
          console.warn("[listing-photos] failed", url, error instanceof Error ? error.message : error);
        }
        done += 1;
        if (done % 100 === 0) {
          await writeLocal(MAP_FILE, JSON.stringify(mapping));
          console.log(`[listing-photos] ${done}/${pending.length}`);
        }
      }
    }),
  );
  await writeLocal(MAP_FILE, JSON.stringify(mapping));

  const swap = (url: string) => mapping[url]?.url ?? tourListingPhoto(url);
  const swapList = (list: string[]) => list.map(swap);
  const changed = (list: string[]) => list.some((u) => swap(u) !== u);

  let carRows = 0;
  let tourRows = 0;
  if (opts.apply) {
    for (const url of new Set(photos.map((p) => p.url))) {
      const next = swap(url);
      if (next === url) continue;
      carRows += (await prisma.carPhoto.updateMany({ where: { url }, data: { url: next } })).count;
    }
    await rewriteStore("partner-cars.json", (store) => {
      let touched = false;
      for (const car of (store.cars as FileCar[] | undefined) ?? []) {
        if (Array.isArray(car.photos) && changed(car.photos)) {
          car.photos = swapList(car.photos);
          touched = true;
        }
      }
      return touched;
    });
    await rewriteStore("car-published-snapshots.json", (store) => {
      let touched = false;
      for (const snap of Object.values(store as Record<string, Snapshot>)) {
        if (snap && Array.isArray(snap.photoUrls) && changed(snap.photoUrls)) {
          snap.photoUrls = swapList(snap.photoUrls);
          touched = true;
        }
      }
      return touched;
    });
    for (const tour of tours) {
      const images = listOf(tour.imageUrls);
      const published = tour.published as { imageUrls?: unknown } | null;
      const publishedImages = listOf(published?.imageUrls);
      if (!changed(images) && !changed(publishedImages)) continue;
      const nextPublished = published && changed(publishedImages)
        ? JSON.stringify({ ...published, imageUrls: swapList(publishedImages) })
        : null;
      tourRows += await prisma.$executeRaw`
        UPDATE tour_listings
        SET "imageUrls" = ${JSON.stringify(swapList(images))}::jsonb,
            published = COALESCE(${nextPublished}::jsonb, published)
        WHERE id = ${tour.id} AND "imageUrls" = ${JSON.stringify(tour.imageUrls)}::jsonb
          AND published IS NOT DISTINCT FROM ${tour.published == null ? null : JSON.stringify(tour.published)}::jsonb`;
    }
  }

  const entries = Object.values(mapping).filter((e): e is Entry => Boolean(e));
  return {
    total: urls.size,
    processed: pending.length,
    converted: entries.length,
    kept: Object.values(mapping).filter((e) => !e).length,
    failed,
    beforeMB: +(entries.reduce((s, e) => s + e.before, 0) / 1e6).toFixed(1),
    afterMB: +(entries.reduce((s, e) => s + e.after, 0) / 1e6).toFixed(1),
    carRows,
    tourRows,
  };
}
