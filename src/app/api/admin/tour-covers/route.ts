import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { cleanTourCoverLocationId, cleanTourCoverUrl } from "@/lib/tours/tour-place-covers";
import {
  listTourCoverPlaces,
  readTourPlaceCovers,
  removeTourPlaceCover,
  saveTourPlaceCover,
} from "@/lib/server/tour-place-covers-store";
import { clearToursPageCache } from "@/lib/server/tours-page";

export const dynamic = "force-dynamic";

async function allowedLocation(id: string): Promise<boolean> {
  const places = await listTourCoverPlaces();
  return places.some((place) => place.id === id);
}

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const covers = await readTourPlaceCovers();
  return NextResponse.json({ covers });
}

export async function POST(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const row = body && typeof body === "object" ? (body as { locationId?: string; url?: string }) : {};
  const locationId = cleanTourCoverLocationId(String(row.locationId || ""));
  const url = cleanTourCoverUrl(String(row.url || ""));
  if (!locationId || !url) return NextResponse.json({ error: "Invalid cover" }, { status: 400 });
  if (!(await allowedLocation(locationId))) {
    return NextResponse.json({ error: "Unknown destination" }, { status: 400 });
  }
  try {
    const covers = await saveTourPlaceCover(locationId, url);
    clearToursPageCache();
    return NextResponse.json({ covers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Save failed" }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const locationId = cleanTourCoverLocationId(new URL(request.url).searchParams.get("locationId") || "");
  if (!locationId) return NextResponse.json({ error: "Invalid cover" }, { status: 400 });
  try {
    const covers = await removeTourPlaceCover(locationId);
    clearToursPageCache();
    return NextResponse.json({ covers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Delete failed" }, { status: 400 });
  }
}
