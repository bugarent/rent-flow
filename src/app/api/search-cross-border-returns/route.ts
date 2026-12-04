import { NextResponse } from "next/server";
import { getCrossBorderReturnPlaces } from "@/lib/server/cross-border-returns";

/** Pickup → other-country return codes for the public search form. */
export async function GET() {
  try {
    const map = await getCrossBorderReturnPlaces();
    return NextResponse.json(map && typeof map === "object" ? map : {}, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[search-cross-border-returns GET]", error);
    return NextResponse.json({}, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
