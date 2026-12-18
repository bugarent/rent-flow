import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { listPartnerActiveTours } from "@/lib/server/tour-listings-store";

export async function GET(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const partnerCode = new URL(request.url).searchParams.get("partnerCode") || "";
  try {
    const tours = await listPartnerActiveTours(partnerCode);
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
