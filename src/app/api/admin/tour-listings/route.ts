import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { listPartnerCabinetTours } from "@/lib/server/tour-listings-store";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const partnerCode = new URL(request.url).searchParams.get("partnerCode") || "";
  try {
    const listing = partnerCode
      ? await prisma.tourListing.findFirst({
          where: { partnerCode },
          select: { partnerId: true },
        })
      : null;
    let partnerId = listing?.partnerId || "";
    if (!partnerId && partnerCode) {
      const { parseCompanySettings } = await import("@/lib/partners/company-settings");
      const { formatTourCode } = await import("@/lib/ids");
      const partners = await prisma.partner.findMany({ select: { id: true, companySettings: true } });
      partnerId =
        partners.find((partner) => formatTourCode(parseCompanySettings(partner.companySettings).tourSequentialNumber) === partnerCode)
          ?.id || "";
    }
    const tours = await listPartnerCabinetTours(partnerId, partnerCode);
    return NextResponse.json({
      count: tours.length,
      tours: tours.map((tour) => ({
        slug: tour.slug,
        title: tour.title,
        summary: tour.summary,
        locationName: tour.locationName,
        countryName: tour.countryName,
        durationLabel: tour.durationLabel,
        priceEur: tour.priceEur,
        imageUrl: tour.imageUrls[0] || "",
        imageAlt: tour.imageAlt,
        moderationStatus: tour.moderationStatus,
        rejectionNote: tour.rejectionNote,
      })),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 500 });
  }
}

/** Approve or reject a tour listing. Public pages show it only after approval. */
export async function PATCH(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = String(body && typeof body === "object" ? (body as { id?: string }).id || "" : "").trim();
  const status = String(body && typeof body === "object" ? (body as { status?: string }).status || "" : "").trim();
  const rejectionNote = String(
    body && typeof body === "object" ? (body as { rejectionNote?: string }).rejectionNote || "" : "",
  ).trim();
  if (!id) return NextResponse.json({ error: "Tour not found" }, { status: 400 });
  if (status !== "APPROVED" && status !== "REJECTED") {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  try {
    const { moderateTourListing } = await import("@/lib/server/tour-listings-store");
    await moderateTourListing(id, status, rejectionNote);
    const { clearToursPageCache } = await import("@/lib/server/tours-page");
    const { revalidatePublishedContent } = await import("@/lib/server/revalidate-public-content");
    const { invalidateAdminModerationUnread } = await import("@/lib/server/admin-moderation-unread");
    clearToursPageCache();
    revalidatePublishedContent();
    invalidateAdminModerationUnread();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Moderation failed" }, { status: 400 });
  }
}

/** Hide one tour listing. The row stays stored; it leaves the public tours page. */
export async function DELETE(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id")?.trim() || "";
  if (!id) return NextResponse.json({ error: "Tour not found" }, { status: 400 });
  try {
    const { hideTourListingByAdmin } = await import("@/lib/server/tour-listings-store");
    await hideTourListingByAdmin(id);
    const { clearToursPageCache } = await import("@/lib/server/tours-page");
    const { revalidatePublishedContent } = await import("@/lib/server/revalidate-public-content");
    const { invalidateAdminModerationUnread } = await import("@/lib/server/admin-moderation-unread");
    clearToursPageCache();
    revalidatePublishedContent();
    invalidateAdminModerationUnread();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Delete failed";
    return NextResponse.json({ error: message }, { status: message === "Tour not found" ? 404 : 500 });
  }
}
