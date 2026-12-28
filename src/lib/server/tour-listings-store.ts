import "server-only";

import { cache } from "react";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { formatTourCode } from "@/lib/ids";
import {
  TOUR_PARTNER_CODE,
  TOUR_PARTNER_EMAIL,
  allDedicatedTours,
  findDedicatedTour,
  type DedicatedTour,
  type TourTicketOption,
} from "@/lib/tours/dedicated-catalog";
import type { TourBookingView } from "@/lib/tours/tour-booking-view";
import { isTourBookingAwaitingPayment, visibleTourBookingsWhere } from "@/lib/tours/tour-booking-visibility";
import { tourListingPhoto } from "@/lib/tours/tour-card-src";

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim()).filter(Boolean);
}

function asTickets(value: unknown): TourTicketOption[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const row = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
      if (!row) return null;
      const price = Number(row.priceEur);
      const title = String(row.title || "").trim();
      if (!title || !Number.isFinite(price) || price < 0) return null;
      const people = Math.trunc(Number(row.people));
      return {
        id: String(row.id || title).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        title,
        note: String(row.note || "").trim(),
        priceEur: Math.round(price * 100) / 100,
        ...(Number.isFinite(people) && people >= 1 ? { people: Math.min(500, people) } : {}),
      };
    })
    .filter((item): item is TourTicketOption => Boolean(item));
}

function fromRow(row: {
  id: string;
  slug: string;
  partnerId: string;
  partnerCode: string;
  locationId: string;
  countryIso2: string;
  countryName: string;
  locationName: string;
  title: string;
  summary: string;
  description: string;
  category: string;
  durationLabel: string;
  durationHours: number;
  priceEur: unknown;
  languages: unknown;
  timeslots: unknown;
  guestChoosesTime?: boolean | null;
  includedItems: unknown;
  notIncludedItems: unknown;
  itinerary: unknown;
  startPoint: string;
  endPoint: string;
  additionalInfo: string;
  tickets: unknown;
  imageUrls: unknown;
  groupSize: number;
  minPeople: number;
}): DedicatedTour {
  const images = asStringList(row.imageUrls).map(tourListingPhoto);
  return {
    id: row.id,
    slug: row.slug,
    locationId: row.locationId,
    countryIso2: row.countryIso2,
    countryName: row.countryName,
    locationName: row.locationName,
    title: row.title,
    summary: row.summary,
    description: row.description,
    category: row.category,
    durationLabel: row.durationLabel,
    durationHours: row.durationHours,
    priceEur: Number(row.priceEur) || 0,
    languages: asStringList(row.languages),
    timeslots: asStringList(row.timeslots),
    guestChoosesTime: Boolean(row.guestChoosesTime),
    includedItems: asStringList(row.includedItems),
    notIncludedItems: asStringList(row.notIncludedItems),
    itinerary: asStringList(row.itinerary),
    startPoint: row.startPoint,
    endPoint: row.endPoint,
    additionalInfo: row.additionalInfo,
    tickets: asTickets(row.tickets),
    imageUrls: images,
    imageAlt: `${row.title} — ${row.locationName}, ${row.countryName}`,
    groupSize: row.groupSize,
    minPeople: row.minPeople,
    partnerCode: row.partnerCode || TOUR_PARTNER_CODE,
  };
}

export type PartnerCabinetTour = DedicatedTour & {
  moderationStatus: string;
  rejectionNote: string;
};

type ListingRow = Parameters<typeof fromRow>[0] & {
  status: string;
  published?: unknown;
  rejectionNote?: string | null;
};

function publishedTour(value: unknown): DedicatedTour | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<DedicatedTour>;
  const slug = String(row.slug || "").trim();
  const title = String(row.title || "").trim();
  if (!slug || !title) return null;
  return {
    id: String(row.id || slug),
    slug,
    locationId: String(row.locationId || ""),
    countryIso2: String(row.countryIso2 || ""),
    countryName: String(row.countryName || ""),
    locationName: String(row.locationName || ""),
    title,
    summary: String(row.summary || ""),
    description: String(row.description || ""),
    category: String(row.category || ""),
    durationLabel: String(row.durationLabel || ""),
    durationHours: Number(row.durationHours) || 0,
    priceEur: Number(row.priceEur) || 0,
    languages: asStringList(row.languages),
    timeslots: asStringList(row.timeslots),
    guestChoosesTime: Boolean(row.guestChoosesTime),
    includedItems: asStringList(row.includedItems),
    notIncludedItems: asStringList(row.notIncludedItems),
    itinerary: asStringList(row.itinerary),
    startPoint: String(row.startPoint || ""),
    endPoint: String(row.endPoint || ""),
    additionalInfo: String(row.additionalInfo || ""),
    tickets: asTickets(row.tickets),
    imageUrls: asStringList(row.imageUrls).map(tourListingPhoto),
    imageAlt: String(row.imageAlt || `${title}`),
    groupSize: Number(row.groupSize) || 12,
    minPeople: Number(row.minPeople) || 1,
    partnerCode: String(row.partnerCode || TOUR_PARTNER_CODE),
  };
}

/** Public guests see the approved tour, or the last approved copy while a change waits. */
function publicFromRow(row: ListingRow): DedicatedTour | null {
  if (row.status === "APPROVED") return fromRow(row);
  if (row.status === "PENDING_REMODERATION" || row.status === "REJECTED") return publishedTour(row.published);
  return null;
}

function cabinetFromRow(row: ListingRow): PartnerCabinetTour {
  return {
    ...fromRow(row),
    moderationStatus: row.status || "APPROVED",
    rejectionNote: String(row.rejectionNote || ""),
  };
}

function toData(tour: DedicatedTour, partnerId: string) {
  return {
    id: tour.id || tour.slug,
    partnerId,
    partnerCode: tour.partnerCode || TOUR_PARTNER_CODE,
    locationId: tour.locationId,
    slug: tour.slug,
    countryIso2: tour.countryIso2,
    countryName: tour.countryName,
    locationName: tour.locationName,
    title: tour.title,
    summary: tour.summary,
    description: tour.description,
    category: tour.category,
    durationLabel: tour.durationLabel,
    durationHours: tour.durationHours,
    priceEur: tour.priceEur,
    languages: tour.languages,
    timeslots: tour.timeslots,
    guestChoosesTime: Boolean(tour.guestChoosesTime),
    includedItems: tour.includedItems,
    notIncludedItems: tour.notIncludedItems,
    itinerary: tour.itinerary,
    startPoint: tour.startPoint,
    endPoint: tour.endPoint,
    additionalInfo: tour.additionalInfo,
    tickets: tour.tickets,
    imageUrls: tour.imageUrls,
    groupSize: tour.groupSize,
    minPeople: tour.minPeople,
  };
}

export async function listCatalogTours(): Promise<DedicatedTour[]> {
  const base = new Map(allDedicatedTours().map((tour) => [tour.slug, tour]));
  try {
    await ensureTourTables();
    const rows = await prisma.tourListing.findMany({ orderBy: { title: "asc" } });
    for (const row of rows) {
      const visible = publicFromRow(row);
      if (!visible) {
        base.delete(row.slug);
        continue;
      }
      base.set(row.slug, visible);
    }
  } catch (error) {
    console.warn("[tour-listings] database catalog unavailable", error);
  }
  return [...base.values()];
}

/** This partner's cabinet tours, including ones waiting for review or rejected. */
export async function listPartnerActiveTours(partnerCode: string): Promise<PartnerCabinetTour[]> {
  const code = partnerCode.trim();
  if (!code) return [];
  const base = new Map<string, PartnerCabinetTour>(
    allDedicatedTours()
      .filter((tour) => tour.partnerCode === code)
      .map((tour) => [tour.slug, { ...tour, moderationStatus: "APPROVED", rejectionNote: "" }]),
  );
  try {
    await ensureTourTables();
    const rows = await prisma.tourListing.findMany({
      where: { partnerCode: code },
      orderBy: { title: "asc" },
    });
    for (const row of rows) {
      if (row.status === "HIDDEN") base.delete(row.slug);
      else base.set(row.slug, cabinetFromRow(row));
    }
  } catch (error) {
    console.warn("[tour-listings] partner catalog unavailable", error);
  }
  return [...base.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** Catalog tours plus this partner's published tour listings that still live on a car row. */
export async function listPartnerCabinetTours(partnerId: string, partnerCode: string): Promise<PartnerCabinetTour[]> {
  const [listed, extras] = await Promise.all([
    listPartnerActiveTours(partnerCode),
    import("@/lib/server/tour-car-listings").then(({ listUnclaimedPartnerCarTours }) =>
      listUnclaimedPartnerCarTours(partnerId, partnerCode),
    ),
  ]);
  const seen = new Set(listed.map((tour) => tour.slug));
  return [
    ...listed,
    ...extras
      .filter((tour) => !seen.has(tour.slug))
      .map((tour) => ({ ...tour, moderationStatus: "APPROVED", rejectionNote: "" })),
  ].sort((a, b) => a.title.localeCompare(b.title));
}

async function loadCatalogTour(slug: string): Promise<DedicatedTour | null> {
  const key = slug.trim().toLowerCase();
  try {
    await ensureTourTables();
    const row = await prisma.tourListing.findUnique({ where: { slug: key } });
    if (row) return publicFromRow(row);
  } catch (error) {
    console.warn("[tour-listings] database tour unavailable", error);
  }
  const seeded = findDedicatedTour(key);
  if (seeded) return seeded;
  const { getUnclaimedCarTour } = await import("@/lib/server/tour-car-listings");
  return getUnclaimedCarTour(key);
}

export const getCatalogTour = cache(loadCatalogTour);

/** Partner edit form: the draft they submitted, including pending and rejected tours. */
export async function getPartnerCabinetTour(
  slug: string,
  partnerId: string,
  partnerCode: string,
): Promise<PartnerCabinetTour | null> {
  const key = slug.trim().toLowerCase();
  if (!key) return null;
  try {
    await ensureTourTables();
    const row = await prisma.tourListing.findUnique({ where: { slug: key } });
    if (row) {
      if (row.status === "HIDDEN") return null;
      if (row.partnerId !== partnerId && row.partnerCode !== partnerCode) return null;
      return cabinetFromRow(row);
    }
  } catch (error) {
    console.warn("[tour-listings] partner tour unavailable", error);
  }
  const listed = await listPartnerCabinetTours(partnerId, partnerCode);
  return listed.find((tour) => tour.slug === key) ?? null;
}

export async function resolveTourPartner(): Promise<{ partnerId: string; partnerCode: string } | null> {
  try {
    const partners = await prisma.partner.findMany({
      select: { id: true, companySettings: true, user: { select: { email: true } } },
    });
    for (const partner of partners) {
      const settings = parseCompanySettings(partner.companySettings);
      const code = formatTourCode(settings.tourSequentialNumber);
      const email = partner.user?.email?.toLowerCase() || "";
      if (code === TOUR_PARTNER_CODE || email === TOUR_PARTNER_EMAIL) {
        return { partnerId: partner.id, partnerCode: code || TOUR_PARTNER_CODE };
      }
    }
  } catch (error) {
    console.warn("[tour-listings] partner lookup failed", error);
  }
  return null;
}

export { seedDedicatedCatalog } from "@/lib/server/seed-dedicated-tours";

/** Hide a tour from the public page. Built-in tours stay hidden instead of coming back from the seed list. */
export async function hidePartnerTour(slug: string, partnerId: string, partnerCode: string) {
  await ensureTourTables();
  const key = slug.trim().toLowerCase();
  if (!key) throw new Error("Tour not found");
  const existing = await prisma.tourListing.findUnique({ where: { slug: key } });
  if (existing && existing.partnerId !== partnerId && existing.partnerCode !== partnerCode) {
    throw new Error("This tour belongs to another partner");
  }
  if (existing) {
    await prisma.tourListing.update({
      where: { slug: key },
      data: { status: "HIDDEN", published: Prisma.DbNull, rejectionNote: "" },
    });
    return;
  }
  const { getUnclaimedCarTour } = await import("@/lib/server/tour-car-listings");
  const carTour = findDedicatedTour(key) ? null : await getUnclaimedCarTour(key, partnerCode);
  if (carTour) {
    const car = await prisma.car.findUnique({ where: { id: key }, select: { partnerId: true } });
    if (!car || car.partnerId !== partnerId) throw new Error("This tour belongs to another partner");
  }
  const base = findDedicatedTour(key) || carTour;
  if (!base) throw new Error("Tour not found");
  const data = toData({ ...base, partnerCode }, partnerId);
  await prisma.tourListing.create({ data: { ...data, status: "HIDDEN" } });
}

/** Admin delete: hide the listing so it leaves the public tours page. */
export async function hideTourListingByAdmin(id: string) {
  await ensureTourTables();
  const key = id.trim();
  if (!key) throw new Error("Tour not found");
  const row = await prisma.tourListing.findFirst({ where: { OR: [{ id: key }, { slug: key }] } });
  if (row) {
    await prisma.tourListing.update({
      where: { id: row.id },
      data: { status: "HIDDEN", published: Prisma.DbNull, rejectionNote: "" },
    });
    return;
  }
  const seed = findDedicatedTour(key.toLowerCase());
  if (!seed) throw new Error("Tour not found");
  const owner = await resolveTourPartner();
  const partnerId = owner?.partnerId || "tour-1112";
  const partnerCode = seed.partnerCode || owner?.partnerCode || TOUR_PARTNER_CODE;
  const data = toData({ ...seed, partnerCode }, partnerId);
  await prisma.tourListing.create({ data: { ...data, status: "HIDDEN" } });
}

function snapshotOf(tour: DedicatedTour) {
  return { ...tour };
}

export async function savePartnerTour(tour: DedicatedTour, partnerId: string, partnerCode: string) {
  await ensureTourTables();
  const data = toData({ ...tour, partnerCode }, partnerId);
  const { id: _ignoredId, ...patch } = data;
  void _ignoredId;
  const existing = await prisma.tourListing.findUnique({ where: { slug: tour.slug } });
  if (existing && existing.partnerId !== partnerId && existing.partnerCode !== partnerCode) {
    throw new Error("This tour belongs to another partner");
  }
  const car = await prisma.car.findUnique({ where: { id: tour.slug }, select: { partnerId: true } });
  if (car && car.partnerId !== partnerId) throw new Error("This tour belongs to another partner");

  const seed = findDedicatedTour(tour.slug);
  let status = "PENDING";
  let published: unknown = existing?.published ?? null;
  if (!existing && seed && seed.partnerCode === partnerCode) {
    published = snapshotOf(seed);
    status = "PENDING_REMODERATION";
  } else if (existing?.status === "APPROVED") {
    published = snapshotOf(fromRow(existing));
    status = "PENDING_REMODERATION";
  } else if (existing?.status === "PENDING_REMODERATION") {
    status = "PENDING_REMODERATION";
  } else if (existing?.status === "REJECTED") {
    status = existing.published ? "PENDING_REMODERATION" : "PENDING";
  } else if (existing?.status === "HIDDEN") {
    published = null;
    status = "PENDING";
  }

  return prisma.tourListing.upsert({
    where: { slug: tour.slug },
    create: { ...data, status, published: published == null ? undefined : (published as Prisma.InputJsonValue), rejectionNote: "" },
    update: {
      ...patch,
      status,
      published: published == null ? Prisma.DbNull : (published as Prisma.InputJsonValue),
      rejectionNote: "",
    },
  });
}

export async function listPendingTourListings() {
  await ensureTourTables();
  return prisma.tourListing.findMany({
    where: { status: { in: ["PENDING", "PENDING_REMODERATION"] } },
    orderBy: { updatedAt: "desc" },
  });
}

export async function moderateTourListing(id: string, status: "APPROVED" | "REJECTED", rejectionNote = "") {
  await ensureTourTables();
  const key = id.trim();
  const row = await prisma.tourListing.findFirst({ where: { OR: [{ id: key }, { slug: key }] } });
  if (!row) throw new Error("Tour not found");
  if (status === "REJECTED" && !rejectionNote.trim()) throw new Error("Write the rejection reason");
  if (status === "APPROVED") {
    return prisma.tourListing.update({
      where: { id: row.id },
      data: { status: "APPROVED", published: Prisma.DbNull, rejectionNote: "" },
    });
  }
  return prisma.tourListing.update({
    where: { id: row.id },
    data: { status: "REJECTED", rejectionNote: rejectionNote.trim() },
  });
}

export type TourBookingInput = {
  tour: DedicatedTour;
  tourDate: string;
  timeslot: string;
  language: string;
  lines: { ticketId: string; qty: number }[];
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  travelerNames: string;
  specialRequirements: string;
  place?: string;
};

export function priceTourBooking(tour: DedicatedTour, lines: { ticketId: string; qty: number }[]) {
  let total = 0;
  let guests = 0;
  const titles: string[] = [];
  const clean = [];
  for (const line of lines) {
    const qty = Math.max(0, Math.min(30, Math.trunc(Number(line.qty) || 0)));
    if (!qty) continue;
    const ticket = tour.tickets.find((item) => item.id === line.ticketId);
    if (!ticket) continue;
    total += ticket.priceEur * qty;
    guests += line.ticketId === "group" ? qty * 4 : qty;
    titles.push(`${qty} × ${ticket.title}`);
    clean.push({ ticketId: ticket.id, title: ticket.title, qty, priceEur: ticket.priceEur });
  }
  return { total: Math.round(total * 100) / 100, guests, titles: titles.join(", "), lines: clean };
}

export async function createTourBooking(input: TourBookingInput) {
  const priced = priceTourBooking(input.tour, input.lines);
  if (priced.total <= 0 || priced.guests < 1) throw new Error("Choose at least one ticket");
  const { tourStartPriceEurForTour } = await import("@/lib/server/tour-start-prices");
  const place = String(input.place || "").trim();
  const startPriceEur = await tourStartPriceEurForTour(input.tour, place ? [place] : []);
  const { getTourBookingSettings, partnerTourDiscountPercent } = await import(
    "@/lib/server/tour-booking-settings-store"
  );
  const { settleTourBookingMoney } = await import("@/lib/tours/tour-booking-money");
  const tourSettings = await getTourBookingSettings();
  await ensureTourTables();
  const owner = await resolveTourPartner();
  const partnerCode = input.tour.partnerCode || owner?.partnerCode || TOUR_PARTNER_CODE;
  const partnerId = owner?.partnerId || "tour-1112";
  const money = settleTourBookingMoney({
    ticketsEur: priced.total,
    startPriceEur,
    depositPercent: tourSettings.depositPercent,
    siteDiscountPercent: tourSettings.siteDiscountPercent,
    partnerDiscountPercent: partnerTourDiscountPercent(tourSettings, [partnerCode, partnerId]),
  });
  const count = await prisma.tourBooking.count();
  const reference = `TB-${1001 + count}`;
  const paymentRequired = money.onlineEur > 0;
  const saved = await prisma.tourBooking.create({
    data: {
      reference,
      bookingType: "tour",
      tourId: input.tour.id,
      locationId: input.tour.locationId,
      partnerId,
      partnerCode,
      tourTitle: input.tour.title,
      locationName: input.tour.locationName,
      tourDate: input.tourDate,
      timeslot: input.timeslot,
      language: input.language,
      ticketTitle: priced.titles,
      guests: priced.guests,
      ticketLines: priced.lines,
      travelerNames: input.travelerNames,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone,
      specialRequirements: input.specialRequirements,
      totalEur: money.chargedEur,
      ticketsEur: money.ticketsEur,
      startPriceEur: money.startPriceEur,
      partnerDiscountPercent: money.partnerDiscountPercent,
      siteDiscountPercent: money.siteDiscountPercent,
      depositPercent: money.depositPercent,
      onlineEur: money.onlineEur,
      cashDueEur: money.cashDueEur,
      paymentStatus: paymentRequired ? "UNPAID" : "NONE",
      currency: "EUR",
      status: "PENDING",
    },
  });
  return {
    id: saved.id,
    reference: saved.reference,
    totalEur: money.chargedEur,
    onlineEur: money.onlineEur,
    cashDueEur: money.cashDueEur,
    paymentRequired,
    status: saved.status,
  };
}

async function tourImageMap() {
  const images = new Map<string, string>();
  try {
    for (const tour of await listCatalogTours()) {
      const url = tour.imageUrls[0] || "";
      if (tour.id) images.set(tour.id, url);
      if (tour.slug) images.set(tour.slug, url);
    }
  } catch {
    /* cards still render without a photo */
  }
  return images;
}

function mapTourBooking(row: {
  id: string;
  reference: string;
  tourId: string;
  tourTitle: string;
  locationName: string;
  tourDate: string;
  timeslot: string;
  language: string;
  ticketTitle: string;
  guests: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  travelerNames: string;
  specialRequirements: string;
  totalEur: unknown;
  ticketsEur?: unknown;
  startPriceEur?: unknown;
  partnerDiscountPercent?: unknown;
  siteDiscountPercent?: unknown;
  depositPercent?: unknown;
  onlineEur?: unknown;
  cashDueEur?: unknown;
  paymentStatus?: string | null;
  partnerCode: string;
  partnerId: string;
  status: string;
  cancelReason?: string | null;
  createdAt: Date;
}, images: Map<string, string>): TourBookingView {
  const totalEur = Number(row.totalEur) || 0;
  const onlineEur = Number(row.onlineEur) || 0;
  const storedCash = Number(row.cashDueEur) || 0;
  const cashDueEur = storedCash > 0 || onlineEur > 0 ? storedCash : totalEur;
  return {
    id: row.id,
    reference: row.reference,
    tourTitle: row.tourTitle,
    locationName: row.locationName,
    tourDate: row.tourDate,
    timeslot: row.timeslot,
    language: row.language,
    ticketTitle: row.ticketTitle,
    guests: row.guests,
    firstName: row.firstName,
    lastName: row.lastName,
    email: row.email,
    phone: row.phone,
    travelerNames: row.travelerNames,
    specialRequirements: row.specialRequirements,
    totalEur,
    ticketsEur: Number(row.ticketsEur) || 0,
    startPriceEur: Number(row.startPriceEur) || 0,
    partnerDiscountPercent: Number(row.partnerDiscountPercent) || 0,
    siteDiscountPercent: Number(row.siteDiscountPercent) || 0,
    depositPercent: Number(row.depositPercent) || 0,
    onlineEur,
    cashDueEur,
    paymentStatus: String(row.paymentStatus || ""),
    partnerCode: row.partnerCode,
    status: row.status,
    cancelReason: String(row.cancelReason || "").trim(),
    imageUrl: images.get(row.tourId) || "",
    createdAt: row.createdAt.toISOString(),
  };
}

function visibleTourBookingScope(partnerId?: string, partnerCode?: string): Prisma.TourBookingWhereInput {
  const or = [
    ...(partnerId ? [{ partnerId }] : []),
    ...(partnerCode ? [{ partnerCode }] : []),
  ];
  return or.length ? { OR: or, ...visibleTourBookingsWhere() } : visibleTourBookingsWhere();
}

export async function listTourBookings(partnerId?: string, partnerCode?: string): Promise<TourBookingView[]> {
  await ensureTourTables();
  const { syncPendingTourBogPayments } = await import("@/lib/server/tour-booking-payment");
  await syncPendingTourBogPayments();
  const rows = await prisma.tourBooking.findMany({
    where: visibleTourBookingScope(partnerId, partnerCode),
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const images = await tourImageMap();
  return rows.map((row) => mapTourBooking(row, images));
}

export async function listTourBookingFlags(partnerId?: string, partnerCode?: string) {
  await ensureTourTables();
  const rows = await prisma.tourBooking.findMany({
    where: visibleTourBookingScope(partnerId, partnerCode),
    select: { id: true, status: true },
    take: 500,
  });
  return rows.map((row) => ({ id: row.id, status: row.status }));
}

export async function listTourBookingIds(partnerId?: string, partnerCode?: string) {
  await ensureTourTables();
  const rows = await prisma.tourBooking.findMany({
    where: visibleTourBookingScope(partnerId, partnerCode),
    select: { id: true },
    take: 500,
  });
  return rows.map((row) => row.id);
}

export async function getTourBookingOwner(id: string) {
  await ensureTourTables();
  const row = await prisma.tourBooking.findUnique({
    where: { id },
    select: { id: true, partnerId: true, partnerCode: true, paymentStatus: true },
  });
  if (!row || isTourBookingAwaitingPayment(row.paymentStatus)) return null;
  return { id: row.id, partnerId: row.partnerId, partnerCode: row.partnerCode };
}

export async function setTourBookingStatus(id: string, status: string, cancelReason?: string) {
  if (!["PENDING", "CONFIRMED", "CANCELLED", "UNFULFILLED"].includes(status)) throw new Error("Unknown status");
  const reason = String(cancelReason || "").trim().slice(0, 500);
  if (status === "CANCELLED" && !reason) throw new Error("Write the cancellation reason");
  await ensureTourTables();
  const current = await prisma.tourBooking.findUnique({ where: { id }, select: { paymentStatus: true } });
  if (!current || isTourBookingAwaitingPayment(current.paymentStatus)) throw new Error("Booking not found");
  const row = await prisma.tourBooking.update({
    where: { id },
    data: status === "CANCELLED" ? { status, cancelReason: reason } : { status },
  });
  if (status === "CANCELLED" || status === "UNFULFILLED") {
    const { releaseHeldTourPayment } = await import("@/lib/server/tour-hold-payment");
    await releaseHeldTourPayment(id);
  }
  return { id: row.id, status: row.status, cancelReason: row.cancelReason || "" };
}
