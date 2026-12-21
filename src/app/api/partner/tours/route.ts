import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import type { DedicatedTour } from "@/lib/tours/dedicated-catalog";
import { tourLocationsForCountries, type TourLocationChoice } from "@/lib/tours/tour-location-options";
import { getPartnerCabinetTour, hidePartnerTour, listPartnerCabinetTours, savePartnerTour } from "@/lib/server/tour-listings-store";
import { clearToursPageCache } from "@/lib/server/tours-page";

async function tourPartner() {
  const session = await requirePartnerApi();
  if (!session?.user) return null;
  const active = await resolveActivePartner(session.user.id, session.user.email);
  if (!active?.id) return null;
  const partner = await prisma.partner.findUnique({ where: { id: active.id } });
  if (!partner) return null;
  const settings = await resolveCompanySettings(partner);
  if (primaryBusinessSector(settings.businessSectors) !== "tour") return null;
  return {
    partnerId: partner.id,
    partnerCode: formatTourCode(settings.tourSequentialNumber) || partner.id,
    countryIso2s: settings.deliveryCountryIso2s || [],
  };
}

function slugify(locationId: string, title: string) {
  const base = `${locationId}-${title}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
  return base || `tour-${Date.now()}`;
}

function readTour(body: unknown, partnerCode: string, locations: TourLocationChoice[]): DedicatedTour | null {
  if (!body || typeof body !== "object") return null;
  const row = body as Record<string, unknown>;
  const location = locations.find((item) => item.id === String(row.locationId || ""));
  if (!location) return null;
  const title = String(row.title || "").trim();
  const price = Number(row.priceEur);
  if (!title || !Number.isFinite(price) || price <= 0) return null;
  const slug = String(row.slug || "").trim() || slugify(location.id, title);
  const list = (value: unknown) =>
    Array.isArray(value) ? value.map((item) => String(item || "").trim()).filter(Boolean) : [];
  const tickets = Array.isArray(row.tickets)
    ? row.tickets
        .map((item) => {
          const ticket = item && typeof item === "object" ? (item as Record<string, unknown>) : null;
          if (!ticket) return null;
          const ticketPrice = Number(ticket.priceEur);
          const ticketTitle = String(ticket.title || "").trim();
          if (!ticketTitle || !Number.isFinite(ticketPrice) || ticketPrice < 0) return null;
          const people = Math.trunc(Number(ticket.people));
          return {
            id: String(ticket.id || ticketTitle).toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            title: ticketTitle,
            note: String(ticket.note || ""),
            priceEur: ticketPrice,
            ...(Number.isFinite(people) && people >= 1 ? { people: Math.min(500, people) } : {}),
          };
        })
        .filter((item): item is DedicatedTour["tickets"][number] => Boolean(item))
    : [];
  const description = String(row.description || "").trim();
  const summary = String(row.summary || "").trim() || description.slice(0, 180);
  const minPeople = Math.max(
    1,
    Math.min(500, Math.trunc(Number(row.minPeople) || Number(tickets[0]?.people) || 1)),
  );
  const savedTickets = tickets.length
    ? tickets.map((ticket, index) => ({
        ...ticket,
        people: ticket.people || minPeople,
        priceEur: index === 0 && !(ticket.priceEur > 0) ? price : ticket.priceEur,
      }))
    : [{ id: "adult", title: "Adult", note: `${minPeople}`, priceEur: price, people: minPeople }];
  return {
    id: slug,
    slug,
    locationId: location.id,
    countryIso2: location.countryIso2,
    countryName: location.country,
    locationName: location.city,
    title,
    summary,
    description,
    category: String(row.category || "city").trim() || "city",
    durationLabel: String(row.durationLabel || "").trim() || "4h",
    durationHours: Number(row.durationHours) || 4,
    priceEur: price,
    languages: list(row.languages),
    timeslots: list(row.timeslots),
    guestChoosesTime: Boolean(row.guestChoosesTime),
    includedItems: list(row.includedItems),
    notIncludedItems: list(row.notIncludedItems),
    itinerary: list(row.itinerary),
    startPoint: String(row.startPoint || "").trim(),
    endPoint: String(row.endPoint || "").trim(),
    additionalInfo: String(row.additionalInfo || "").trim(),
    tickets: savedTickets,
    imageUrls: list(row.imageUrls),
    imageAlt: `${title} — ${location.city}`,
    groupSize: Math.max(1, Math.min(500, Math.trunc(Number(row.groupSize) || 12))),
    minPeople,
    partnerCode,
  };
}

export async function GET() {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const tours = await listPartnerCabinetTours(partner.partnerId, partner.partnerCode);
  return NextResponse.json({ tours });
}

export async function POST(request: Request) {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const locations = [...tourLocationsForCountries(partner.countryIso2s)];
  const postedId = body && typeof body === "object" ? String((body as { locationId?: string }).locationId || "") : "";
  const postedSlug = body && typeof body === "object" ? String((body as { slug?: string }).slug || "").trim() : "";
  if (postedSlug && postedId && !locations.some((item) => item.id === postedId)) {
    const existing = await getPartnerCabinetTour(postedSlug, partner.partnerId, partner.partnerCode);
    if (existing && existing.partnerCode === partner.partnerCode && existing.locationId === postedId) {
      locations.push({
        id: existing.locationId,
        code: existing.locationId.toUpperCase(),
        city: existing.locationName,
        country: existing.countryName,
        countryIso2: existing.countryIso2,
      });
    }
  }
  const tour = readTour(body, partner.partnerCode, locations);
  if (!tour) return NextResponse.json({ error: "Enter a title, location and price" }, { status: 400 });
  try {
    const existing = await prisma.tourListing.findUnique({
      where: { slug: tour.slug },
      select: { id: true },
    });
    const saved = await savePartnerTour(tour, partner.partnerId, partner.partnerCode);
    if (!existing) {
      const { assignTourListingNumber } = await import("@/lib/server/tour-listing-numbers");
      await assignTourListingNumber([saved.id, saved.slug]);
    }
    clearToursPageCache();
    const { revalidatePublishedContent } = await import("@/lib/server/revalidate-public-content");
    const { invalidateAdminModerationUnread } = await import("@/lib/server/admin-moderation-unread");
    revalidatePublishedContent();
    invalidateAdminModerationUnread();
    return NextResponse.json({ slug: tour.slug, status: saved.status });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Save failed" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const slug = String(body && typeof body === "object" ? (body as { slug?: string }).slug || "" : "").trim();
  if (!slug) return NextResponse.json({ error: "Tour not found" }, { status: 400 });
  try {
    await hidePartnerTour(slug, partner.partnerId, partner.partnerCode);
    clearToursPageCache();
    const { revalidatePublishedContent } = await import("@/lib/server/revalidate-public-content");
    const { invalidateAdminModerationUnread } = await import("@/lib/server/admin-moderation-unread");
    revalidatePublishedContent();
    invalidateAdminModerationUnread();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Delete failed" }, { status: 400 });
  }
}
