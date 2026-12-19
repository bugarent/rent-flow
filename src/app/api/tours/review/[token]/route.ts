import { NextResponse } from "next/server";
import { clampReviewScore } from "@/lib/tours/tour-review-types";
import { submitTourReviewInvite } from "@/lib/server/tour-review-invites";
import { TourReviewError } from "@/lib/server/tour-reviews-store";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return String(value || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const body = await request.json().catch(() => null);
  const row = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const scores = {
    scorePrice: clampReviewScore(row.scorePrice),
    scoreService: clampReviewScore(row.scoreService),
    scoreOrganization: clampReviewScore(row.scoreOrganization),
    scoreAccess: clampReviewScore(row.scoreAccess),
  };
  if (!scores.scorePrice || !scores.scoreService || !scores.scoreOrganization || !scores.scoreAccess) {
    return NextResponse.json({ error: "Choose a score from 1 to 10 for each part." }, { status: 400 });
  }
  const photoUrls = Array.isArray(row.photoUrls) ? row.photoUrls.map((item) => String(item || "")) : [];
  try {
    await submitTourReviewInvite({
      token,
      locale: row.locale === "ka" || row.locale === "ru" ? row.locale : "en",
      comment: cleanText(row.comment, 1200),
      scores: {
        scorePrice: scores.scorePrice,
        scoreService: scores.scoreService,
        scoreOrganization: scores.scoreOrganization,
        scoreAccess: scores.scoreAccess,
      },
      photoUrls,
    });
    return NextResponse.json({ ok: true, pending: true });
  } catch (error) {
    if (error instanceof TourReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.warn("[tour-reviews] invite submit failed", error);
    return NextResponse.json({ error: "Could not save the review." }, { status: 500 });
  }
}
