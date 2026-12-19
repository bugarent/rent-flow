import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { getCatalogTour, listCatalogTours } from "@/lib/server/tour-listings-store";
import {
  createTourReview,
  deleteTourReview,
  listRejectedTourReviewsForPartner,
  loadAdminTourReviews,
  setTourReviewStatus,
  TourReviewError,
} from "@/lib/server/tour-reviews-store";
import { clearToursPageCache } from "@/lib/server/tours-page";
import { clampReviewScore, type TourReviewStatus } from "@/lib/tours/tour-review-types";

export const dynamic = "force-dynamic";

function cleanText(value: unknown, max: number) {
  return String(value || "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

async function payload() {
  const tours = await listCatalogTours();
  return loadAdminTourReviews(tours.map((tour) => ({ slug: tour.slug, title: tour.title })));
}

function fail(error: unknown) {
  if (error instanceof TourReviewError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.warn("[tour-reviews] admin failed", error);
  return NextResponse.json({ error: "Could not update reviews." }, { status: 500 });
}

export async function GET(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const partnerCode = url.searchParams.get("partnerCode") || "";
  const status = url.searchParams.get("status") || "";
  try {
    if (partnerCode && status === "REJECTED") {
      const reviews = await listRejectedTourReviewsForPartner("", partnerCode);
      return NextResponse.json({ reviews }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(await payload());
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const row = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const tour = await getCatalogTour(String(row.tourSlug || ""));
  if (!tour) return NextResponse.json({ error: "Tour not found." }, { status: 404 });
  const scores = {
    scorePrice: clampReviewScore(row.scorePrice),
    scoreService: clampReviewScore(row.scoreService),
    scoreOrganization: clampReviewScore(row.scoreOrganization),
    scoreAccess: clampReviewScore(row.scoreAccess),
  };
  if (!scores.scorePrice || !scores.scoreService || !scores.scoreOrganization || !scores.scoreAccess) {
    return NextResponse.json({ error: "Choose a score from 1 to 10 for each part." }, { status: 400 });
  }
  const status: TourReviewStatus = row.status === "PENDING" ? "PENDING" : "PUBLISHED";
  try {
    await createTourReview({
      tourSlug: tour.slug,
      tourTitle: tour.title,
      authorName: cleanText(row.authorName, 60),
      locale: row.locale === "ka" || row.locale === "ru" ? row.locale : "en",
      comment: cleanText(row.comment, 1200),
      scores: {
        scorePrice: scores.scorePrice,
        scoreService: scores.scoreService,
        scoreOrganization: scores.scoreOrganization,
        scoreAccess: scores.scoreAccess,
      },
      status,
    });
    clearToursPageCache();
    return NextResponse.json(await payload());
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const row = body && typeof body === "object" ? (body as { id?: string; status?: string }) : {};
  const status =
    row.status === "PUBLISHED" || row.status === "HIDDEN" || row.status === "PENDING" || row.status === "REJECTED"
      ? row.status
      : "";
  if (!row.id || !status) return NextResponse.json({ error: "Invalid review." }, { status: 400 });
  try {
    await setTourReviewStatus(row.id, status);
    clearToursPageCache();
    return NextResponse.json(await payload());
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id) return NextResponse.json({ error: "Invalid review." }, { status: 400 });
  try {
    await deleteTourReview(id);
    clearToursPageCache();
    return NextResponse.json(await payload());
  } catch (error) {
    return fail(error);
  }
}
