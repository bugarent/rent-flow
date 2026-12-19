import "server-only";

import { parseCarDetails } from "@/lib/cars/car-details";
import { publicListingStatusWhere } from "@/lib/cars/listing-visibility";
import { placeSlug } from "@/lib/catalog/search-places";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { prisma } from "@/lib/prisma";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { readTourStory } from "@/lib/tours/tour-story";

type CarTourRow = {
  id: string;
  partnerId: string;
  title: string;
  description: string;
  dailyRateEur: unknown;
  photos: { url: string }[];
  deliveryPrices: { deliveryLocationId: string }[];
};

function pickupFromDetails(details: unknown) {
  const row = details && typeof details === "object" ? (details as Record<string, unknown>) : null;
  const places = Array.isArray(row?.pickupPlaces) ? row.pickupPlaces : [];
  const first = places.find((item) => item && typeof item === "object") as
    | { deliveryLocationId?: string; cityLabel?: string; placeLabel?: string; cityKey?: string }
    | undefined;
  return first || null;
}

async function locationForCar(car: CarTourRow) {
  const details = parseCarDetails(car.description);
  const pickup = pickupFromDetails(details);
  const locationId = car.deliveryPrices[0]?.deliveryLocationId || pickup?.deliveryLocationId || "";
  let city = String(pickup?.cityLabel || "").trim();
  let countryIso2 = "";
  let countryName = "";
  if (locationId) {
    try {
      const { listDeliveryLocations } = await import("@/lib/server/delivery-locations");
      const locations = await listDeliveryLocations({ activeOnly: false });
      const loc = locations.find((item) => item.id === locationId);
      if (loc) {
        city = city || String(loc.cityName || "").trim();
        countryIso2 = String(loc.countryIso2 || "").trim().toUpperCase();
        countryName = String(loc.country || "").trim();
      }
    } catch (error) {
      console.warn("[tour-car-listings] location lookup failed", error);
    }
  }
  if (!city && pickup?.cityKey) {
    const parts = String(pickup.cityKey).split("::");
    if (!countryIso2 && parts[0]) countryIso2 = parts[0].toUpperCase();
    if (parts[1]) city = parts[1];
  }
  if (!countryName && countryIso2) countryName = worldCountryName(countryIso2) || countryIso2;
  const slugCity = placeSlug(city) || "tour";
  const mappedId = countryIso2 ? `${countryIso2.toLowerCase()}-${slugCity}` : slugCity;
  return {
    locationId: mappedId,
    locationName: city || pickup?.placeLabel || "Tour",
    countryIso2,
    countryName: countryName || countryIso2,
  };
}

export async function dedicatedTourFromCarListing(
  car: CarTourRow,
  partnerCode: string,
): Promise<DedicatedTour | null> {
  const story = readTourStory(parseCarDetails(car.description), car.title);
  if (!story?.title) return null;
  const place = await locationForCar(car);
  const price =
    story.pricePerPersonEur && story.pricePerPersonEur > 0
      ? story.pricePerPersonEur
      : Number(car.dailyRateEur) || 0;
  if (price <= 0) return null;
  const days = Math.max(1, story.dayCount || 1);
  const images = car.photos.map((photo) => photo.url).filter(Boolean);
  const itinerary = story.days.map((day) => day.trim()).filter(Boolean);
  return {
    id: car.id,
    slug: car.id,
    locationId: place.locationId,
    countryIso2: place.countryIso2,
    countryName: place.countryName,
    locationName: place.locationName,
    title: story.title,
    summary: story.summary,
    description: story.summary,
    category: "tour",
    durationLabel: days === 1 ? "1 day" : `${days} days`,
    durationHours: days * 24,
    priceEur: Math.round(price * 100) / 100,
    languages: ["Georgian", "English"],
    timeslots: ["09:00"],
    includedItems: [],
    notIncludedItems: [],
    itinerary: itinerary.length ? itinerary : [story.title],
    startPoint: place.locationName,
    endPoint: place.locationName,
    additionalInfo: "",
    tickets: [{ id: "adult", title: "Adult", note: "Per person", priceEur: Math.round(price * 100) / 100 }],
    imageUrls: images,
    imageAlt: `${story.title} — ${place.locationName}`,
    groupSize: story.groupSize || 12,
    minPeople: story.minPeople || 1,
    partnerCode,
  };
}

async function loadApprovedTourCars(partnerId?: string): Promise<CarTourRow[]> {
  return prisma.car.findMany({
    where: {
      ...publicListingStatusWhere,
      ...(partnerId ? { partnerId } : {}),
      OR: [{ description: { contains: '"listingKind":"tour"' } }, { description: { contains: '"tourTitle":' } }],
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      partnerId: true,
      title: true,
      description: true,
      dailyRateEur: true,
      photos: { orderBy: { sortOrder: "asc" }, select: { url: true } },
      deliveryPrices: { select: { deliveryLocationId: true } },
    },
  });
}

/** Car-table tour listings that are not already stored as TourListing rows. */
export async function listUnclaimedPartnerCarTours(partnerId: string, partnerCode: string): Promise<DedicatedTour[]> {
  const id = partnerId.trim();
  if (!id) return [];
  try {
    const [cars, claimed] = await Promise.all([
      loadApprovedTourCars(id),
      prisma.tourListing.findMany({
        where: { OR: [{ partnerId: id }, { partnerCode }] },
        select: { id: true, slug: true },
      }),
    ]);
    const taken = new Set(claimed.flatMap((row) => [row.id, row.slug]));
    const tours: DedicatedTour[] = [];
    for (const car of cars) {
      if (taken.has(car.id)) continue;
      const tour = await dedicatedTourFromCarListing(car, partnerCode);
      if (tour) tours.push(tour);
    }
    return tours;
  } catch (error) {
    console.warn("[tour-car-listings] partner car tours unavailable", error);
    return [];
  }
}

export async function getUnclaimedCarTour(slug: string, partnerCode = ""): Promise<DedicatedTour | null> {
  const key = slug.trim();
  if (!key) return null;
  try {
    const claimed = await prisma.tourListing.findFirst({
      where: { OR: [{ id: key }, { slug: key }] },
      select: { id: true },
    });
    if (claimed) return null;
    const car = await prisma.car.findFirst({
      where: {
        id: key,
        ...publicListingStatusWhere,
        OR: [{ description: { contains: '"listingKind":"tour"' } }, { description: { contains: '"tourTitle":' } }],
      },
      select: {
        id: true,
        partnerId: true,
        title: true,
        description: true,
        dailyRateEur: true,
        photos: { orderBy: { sortOrder: "asc" }, select: { url: true } },
        deliveryPrices: { select: { deliveryLocationId: true } },
      },
    });
    if (!car) return null;
    return dedicatedTourFromCarListing(car, partnerCode);
  } catch (error) {
    console.warn("[tour-car-listings] car tour unavailable", error);
    return null;
  }
}

export async function claimedTourListingKeys(): Promise<Set<string>> {
  try {
    const rows = await prisma.tourListing.findMany({ select: { id: true, slug: true } });
    return new Set(rows.flatMap((row) => [row.id, row.slug].filter(Boolean)));
  } catch (error) {
    console.warn("[tour-car-listings] listing keys unavailable", error);
    return new Set();
  }
}
