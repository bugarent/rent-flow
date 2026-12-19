import { NextResponse } from "next/server";
import { getCatalogTour } from "@/lib/server/tour-listings-store";
import { createTourReview, TourReviewError } from "@/lib/server/tour-reviews-store";
import { clampReviewScore } from "@/lib/tours/tour-review-types";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return String(value || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const tour = await getCatalogTour(slug);
  if (!tour) return NextResponse.json({ error: "Tour not found." }, { status: 404 });
  const body = await request.json().catch(() => null);
  const row = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (String(row.company || "").trim()) return NextResponse.json({ ok: true });
  const scores = {
    scorePrice: clampReviewScore(row.scorePrice),
    scoreService: clampReviewScore(row.scoreService),
    scoreOrganization: clampReviewScore(row.scoreOrganization),
    scoreAccess: clampReviewScore(row.scoreAccess),
  };
  if (!scores.scorePrice || !scores.scoreService || !scores.scoreOrganization || !scores.scoreAccess) {
    return NextResponse.json({ error: "Choose a score from 1 to 10 for each part." }, { status: 400 });
  }
  const locale = row.locale === "ka" || row.locale === "ru" ? row.locale : "en";
  try {
    await createTourReview({
      tourSlug: tour.slug,
      tourTitle: tour.title,
      authorName: cleanText(row.authorName, 60),
      locale,
      comment: cleanText(row.comment, 1200),
      scores: {
        scorePrice: scores.scorePrice,
        scoreService: scores.scoreService,
        scoreOrganization: scores.scoreOrganization,
        scoreAccess: scores.scoreAccess,
      },
      status: "PENDING",
    });
    return NextResponse.json({ ok: true, pending: true });
  } catch (error) {
    if (error instanceof TourReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.warn("[tour-reviews] create failed", error);
    return NextResponse.json({ error: "Could not save the review." }, { status: 500 });
  }
}
