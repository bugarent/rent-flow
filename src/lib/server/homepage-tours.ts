import "server-only";

import { parseCarDetails } from "@/lib/cars/car-details";
import { readTourStory } from "@/lib/tours/tour-story";
import { createTtlCache } from "@/lib/server/ttl-cache";

export type HomepageTourCard = {
  id: string;
  title: string;
  summary: string;
  dayCount: number;
  imageUrl: string;
  priceFromEur?: number | null;
  pricePerPerson?: boolean;
  groupSize?: number | null;
  minPeople?: number | null;
};

const cache = createTtlCache<HomepageTourCard[]>(15_000);

export function clearHomepageToursCache() {
  cache.clear();
}

function tourFromDescription(
  id: string,
  title: string,
  description: string,
  imageUrl: string,
  priceFromEur?: number | null,
): HomepageTourCard | null {
  const details = parseCarDetails(description);
  const story = readTourStory(details, title);
  if (!story?.title) return null;
  const photo = String(imageUrl || "").trim();
  if (!photo) return null;
  const price = typeof priceFromEur === "number" && Number.isFinite(priceFromEur) && priceFromEur > 0 ? priceFromEur : null;
  return {
    id,
    title: story.title,
    summary: story.summary,
    dayCount: story.dayCount,
    imageUrl: photo,
    priceFromEur: story.pricePerPersonEur ?? price,
    pricePerPerson: story.pricePerPersonEur != null,
    groupSize: story.groupSize,
    minPeople: story.minPeople,
  };
}

async function loadHomepageToursUncached(): Promise<HomepageTourCard[]> {
  const out: HomepageTourCard[] = [];
  const seen = new Set<string>();

  try {
    const { prisma } = await import("@/lib/prisma");
    const rows = await prisma.car.findMany({
      where: {
        status: "APPROVED",
        OR: [
          { description: { contains: '"listingKind":"tour"' } },
          { description: { contains: '"tourTitle":' } },
        ],
      },
      orderBy: { updatedAt: "desc" },
      take: 24,
      select: {
        id: true,
        title: true,
        description: true,
        dailyRateEur: true,
        photos: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          select: { url: true },
        },
      },
    });
    for (const row of rows) {
      const card = tourFromDescription(
        row.id,
        row.title,
        row.description,
        row.photos[0]?.url || "",
        Number(row.dailyRateEur),
      );
      if (!card || seen.has(card.id)) continue;
      seen.add(card.id);
      out.push(card);
    }
  } catch (error) {
    console.warn("[homepage-tours] database unavailable", error);
  }

  try {
    const { listFileCars } = await import("@/lib/server/partner-cars-store");
    const fileCars = await listFileCars();
    for (const car of fileCars) {
      if (car.status !== "APPROVED" || seen.has(car.id)) continue;
      const photo = Array.isArray(car.photos) ? String(car.photos[0] || "") : "";
      const card = tourFromDescription(
        car.id,
        car.title || car.make,
        car.description || "",
        photo,
        Number(car.dailyRateEur),
      );
      if (!card) continue;
      seen.add(card.id);
      out.push(card);
    }
  } catch (error) {
    console.warn("[homepage-tours] file cars unavailable", error);
  }

  return out.slice(0, 16);
}

export async function loadHomepageTours(): Promise<HomepageTourCard[]> {
  const hit = cache.get();
  if (hit) return hit;
  try {
    const rows = await loadHomepageToursUncached();
    cache.set(rows);
    return rows;
  } catch (error) {
    console.warn("[homepage-tours] load failed", error);
    return cache.peek() ?? [];
  }
}
