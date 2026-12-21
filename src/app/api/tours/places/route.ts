import { NextResponse } from "next/server";
import { loadToursCatalog } from "@/lib/server/tours-page";

export const dynamic = "force-dynamic";

/** Tour destinations for the homepage search bar: just code, label and counts, never the whole catalog. */
export async function GET() {
  try {
    const catalog = await loadToursCatalog();
    const places = catalog.places.map((place) => ({
      code: place.code,
      label: place.label,
      country: place.country,
      countryIso2: place.countryIso2,
      tourCount: place.tourCount,
    }));
    return NextResponse.json({ places }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ places: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
