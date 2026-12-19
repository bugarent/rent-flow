import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Public tour pages no longer accept open ratings. Guests review from the emailed link. */
export async function POST() {
  return NextResponse.json(
    { error: "Ratings are sent from the review link after the tour." },
    { status: 403 },
  );
}
