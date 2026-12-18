import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { uploadImageToCloudinary } from "@/lib/server/cloudinary-upload";
import { clearToursPageCache } from "@/lib/server/tours-page";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { encodeTourPhoto } from "@/lib/tours/tour-photo-encode";

function urlsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

function shouldSkip(url: string) {
  if (!url || url.startsWith("/images/")) return true;
  return url.includes("/tour-photos/");
}

async function loadImage(url: string): Promise<Uint8Array | null> {
  const absolute = url.startsWith("/") ? `https://rentairportcars.com${url.split(/[?#]/)[0]}` : url;
  if (!/^https?:/i.test(absolute)) return null;
  try {
    const res = await fetch(absolute);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") || "";
    if (type.includes("text/html")) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** Shrink tour listing photos already in storage. Car photos are not read. */
export async function recompressStoredTourPhotos() {
  await ensureTourTables();
  const rows = await prisma.tourListing.findMany({ select: { id: true, imageUrls: true } });
  let checked = 0;
  let converted = 0;
  let savedBytes = 0;
  for (const row of rows) {
    const urls = urlsOf(row.imageUrls);
    let changed = false;
    const next = [...urls];
    for (let index = 0; index < urls.length; index += 1) {
      const url = urls[index];
      if (shouldSkip(url)) continue;
      checked += 1;
      const bytes = await loadImage(url);
      if (!bytes) continue;
      const encoded = await encodeTourPhoto(bytes);
      if (!encoded) continue;
      const publicId = `${Date.now()}-${randomBytes(6).toString("hex")}`;
      const uploaded = await uploadImageToCloudinary({
        bytes: encoded,
        folder: "tour-photos",
        publicId,
      });
      next[index] = uploaded.secureUrl;
      changed = true;
      converted += 1;
      savedBytes += bytes.length - encoded.length;
    }
    if (!changed) continue;
    await prisma.tourListing.update({ where: { id: row.id }, data: { imageUrls: next } });
  }
  if (converted) clearToursPageCache();
  return { listings: rows.length, checked, converted, savedBytes };
}
