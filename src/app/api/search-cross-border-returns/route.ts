import { NextResponse } from "next/server";
import { getCrossBorderReturnPlaces } from "@/lib/server/cross-border-returns";

/** Pickup → other-country return codes (+ min fees) for the public search form. */
export async function GET() {
  try {
    const data = await getCrossBorderReturnPlaces();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[search-cross-border-returns GET]", error);
    return NextResponse.json(
      { returns: {}, fees: {} },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
