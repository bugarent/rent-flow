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
      })),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 500 });
  }
}

/** Hide one tour listing. The row stays stored; it leaves the public tours page. */
export async function DELETE(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id")?.trim() || "";
  if (!id) return NextResponse.json({ error: "Tour not found" }, { status: 400 });
  try {
    const updated = await prisma.tourListing.updateMany({
      where: { OR: [{ id }, { slug: id }] },
      data: { status: "HIDDEN" },
    });
    if (!updated.count) return NextResponse.json({ error: "Tour not found" }, { status: 404 });
    const { clearToursPageCache } = await import("@/lib/server/tours-page");
    clearToursPageCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Delete failed" }, { status: 500 });
  }
}
