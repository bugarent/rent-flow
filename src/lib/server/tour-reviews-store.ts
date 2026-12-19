import "server-only";

import type { PublicTourOffer, TourPlaceCard, ToursCatalog } from "@/lib/tours/tours-catalog";
import {
  EMPTY_REVIEW_SUMMARY,
  overallReviewScore,
  roundReviewScore,
  type PublicTourReview,
  type TourReviewAdminRow,
  type TourReviewCounts,
  type TourReviewOverview,
  type TourReviewScores,
  type TourReviewStatus,
  type TourReviewSummary,
  type TourReviewTourStat,
} from "@/lib/tours/tour-review-types";
import { prisma } from "@/lib/prisma";
import { ensureTourTables } from "@/lib/server/tour-tables";

const STATUSES = new Set<TourReviewStatus>(["PENDING", "PUBLISHED", "HIDDEN", "REJECTED"]);

export class TourReviewError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type ReviewRow = {
  id: string;
  tourSlug: string;
  tourTitle: string;
  authorName: string;
  locale: string;
  comment: string;
  scorePrice: number;
  scoreService: number;
  scoreOrganization: number;
  scoreAccess: number;
  scoreOverall: number;
  status: string;
  photoUrls?: unknown;
  partnerId?: string;
  partnerCode?: string;
  bookingId?: string;
  createdAt: Date;
};

function asStatus(value: string): TourReviewStatus {
  return STATUSES.has(value as TourReviewStatus) ? (value as TourReviewStatus) : "PENDING";
}

export function asTourReviewPhotoUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item || "").trim())
    .filter((url) => url.startsWith("/uploads/tour-review-photos/"))
    .slice(0, 6);
}

function toPublic(row: ReviewRow): PublicTourReview {
  return {
    id: row.id,
    authorName: row.authorName,
    locale: row.locale,
    comment: row.comment,
    scorePrice: row.scorePrice,
    scoreService: row.scoreService,
    scoreOrganization: row.scoreOrganization,
    scoreAccess: row.scoreAccess,
    scoreOverall: roundReviewScore(row.scoreOverall),
    photoUrls: asTourReviewPhotoUrls(row.photoUrls),
    createdAt: row.createdAt.toISOString(),
  };
}

function toAdmin(row: ReviewRow): TourReviewAdminRow {
  return {
    ...toPublic(row),
    tourSlug: row.tourSlug,
    tourTitle: row.tourTitle,
    status: asStatus(row.status),
    partnerId: row.partnerId || "",
    partnerCode: row.partnerCode || "",
    bookingId: row.bookingId || "",
  };
}

function toSummary(row: {
  averageScore: number;
  ratingCount: number;
  commentCount: number;
  avgPrice: number;
  avgService: number;
  avgOrganization: number;
  avgAccess: number;
} | null): TourReviewSummary {
  if (!row || row.ratingCount <= 0) return { ...EMPTY_REVIEW_SUMMARY };
  return {
    averageScore: roundReviewScore(row.averageScore),
    ratingCount: row.ratingCount,
    commentCount: row.commentCount,
    avgPrice: roundReviewScore(row.avgPrice),
    avgService: roundReviewScore(row.avgService),
    avgOrganization: roundReviewScore(row.avgOrganization),
    avgAccess: roundReviewScore(row.avgAccess),
  };
}

async function recompute(tourSlug: string, tourTitle: string) {
  const where = { tourSlug, status: "PUBLISHED" };
  const [aggregate, commentCount] = await Promise.all([
    prisma.tourReview.aggregate({
      where,
      _avg: {
        scoreOverall: true,
        scorePrice: true,
        scoreService: true,
        scoreOrganization: true,
        scoreAccess: true,
      },
      _count: { _all: true },
    }),
    prisma.tourReview.count({ where: { ...where, comment: { not: "" } } }),
  ]);
  const ratingCount = aggregate._count._all;
  await prisma.tourReviewStat.upsert({
    where: { tourSlug },
    create: {
      tourSlug,
      tourTitle,
      averageScore: roundReviewScore(aggregate._avg.scoreOverall || 0),
      ratingCount,
      commentCount,
      avgPrice: roundReviewScore(aggregate._avg.scorePrice || 0),
      avgService: roundReviewScore(aggregate._avg.scoreService || 0),
      avgOrganization: roundReviewScore(aggregate._avg.scoreOrganization || 0),
      avgAccess: roundReviewScore(aggregate._avg.scoreAccess || 0),
    },
    update: {
      tourTitle: tourTitle || undefined,
      averageScore: roundReviewScore(aggregate._avg.scoreOverall || 0),
      ratingCount,
      commentCount,
      avgPrice: roundReviewScore(aggregate._avg.scorePrice || 0),
      avgService: roundReviewScore(aggregate._avg.scoreService || 0),
      avgOrganization: roundReviewScore(aggregate._avg.scoreOrganization || 0),
      avgAccess: roundReviewScore(aggregate._avg.scoreAccess || 0),
    },
  });
}

export async function getTourReviewSummary(tourSlug: string): Promise<TourReviewSummary> {
  try {
    await ensureTourTables();
    const row = await prisma.tourReviewStat.findUnique({ where: { tourSlug } });
    return toSummary(row);
  } catch (error) {
    console.warn("[tour-reviews] summary unavailable", error);
    return { ...EMPTY_REVIEW_SUMMARY };
  }
}

export async function listPublishedTourReviews(tourSlug: string): Promise<PublicTourReview[]> {
  try {
    await ensureTourTables();
    const rows = await prisma.tourReview.findMany({
      where: { tourSlug, status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return rows.map(toPublic);
  } catch (error) {
    console.warn("[tour-reviews] list unavailable", error);
    return [];
  }
}

export async function createTourReview(input: {
  tourSlug: string;
  tourTitle: string;
  authorName: string;
  locale: string;
  comment: string;
  scores: TourReviewScores;
  status: TourReviewStatus;
  photoUrls?: string[];
  partnerId?: string;
  partnerCode?: string;
  bookingId?: string;
}) {
  await ensureTourTables();
  if (input.bookingId) {
    const existing = await prisma.tourReview.findFirst({
      where: { bookingId: input.bookingId },
      select: { id: true },
    });
    if (existing) throw new TourReviewError("This booking already has a review.", 409);
  } else {
    const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const duplicate = await prisma.tourReview.findFirst({
      where: {
        tourSlug: input.tourSlug,
        authorName: input.authorName,
        comment: input.comment,
        createdAt: { gte: since },
      },
      select: { id: true },
    });
    if (duplicate) throw new TourReviewError("A matching review was just sent.", 409);
  }
  const row = await prisma.tourReview.create({
    data: {
      tourSlug: input.tourSlug,
      tourTitle: input.tourTitle,
      authorName: input.authorName,
      locale: input.locale,
      comment: input.comment,
      scorePrice: input.scores.scorePrice,
      scoreService: input.scores.scoreService,
      scoreOrganization: input.scores.scoreOrganization,
      scoreAccess: input.scores.scoreAccess,
      scoreOverall: overallReviewScore(input.scores),
      status: input.status,
      photoUrls: asTourReviewPhotoUrls(input.photoUrls || []),
      partnerId: input.partnerId || "",
      partnerCode: input.partnerCode || "",
      bookingId: input.bookingId || "",
    },
  });
  await recompute(input.tourSlug, input.tourTitle);
  return toAdmin(row);
}

export async function setTourReviewStatus(id: string, status: TourReviewStatus) {
  await ensureTourTables();
  const existing = await prisma.tourReview.findUnique({ where: { id } });
  if (!existing) throw new TourReviewError("Review not found.", 404);
  const row = await prisma.tourReview.update({ where: { id }, data: { status } });
  await recompute(existing.tourSlug, existing.tourTitle);
  return toAdmin(row);
}

export async function deleteTourReview(id: string) {
  await ensureTourTables();
  const existing = await prisma.tourReview.findUnique({ where: { id } });
  if (!existing) throw new TourReviewError("Review not found.", 404);
  await prisma.tourReview.delete({ where: { id } });
  await recompute(existing.tourSlug, existing.tourTitle);
}

export async function listRejectedTourReviewsForPartner(partnerId: string, partnerCode: string) {
  await ensureTourTables();
  const id = partnerId.trim();
  const code = partnerCode.trim();
  if (!id && !code) return [];
  const rows = await prisma.tourReview.findMany({
    where: {
      status: "REJECTED",
      OR: [...(id ? [{ partnerId: id }] : []), ...(code ? [{ partnerCode: code }] : [])],
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(toAdmin);
}

export async function loadAdminTourReviews(tours: { slug: string; title: string }[]) {
  await ensureTourTables();
  const [stats, reviews, pendingCount, hiddenCount, rejectedCount] = await Promise.all([
    prisma.tourReviewStat.findMany(),
    prisma.tourReview.findMany({ orderBy: { createdAt: "desc" }, take: 400 }),
    prisma.tourReview.count({ where: { status: "PENDING" } }),
    prisma.tourReview.count({ where: { status: "HIDDEN" } }),
    prisma.tourReview.count({ where: { status: "REJECTED" } }),
  ]);
  const bySlug = new Map(stats.map((row) => [row.tourSlug, row]));
  const seen = new Set<string>();
  const tourStats: TourReviewTourStat[] = [];
  for (const tour of tours) {
    seen.add(tour.slug);
    const row = bySlug.get(tour.slug);
    tourStats.push({ tourSlug: tour.slug, tourTitle: tour.title, ...toSummary(row ?? null) });
  }
  for (const row of stats) {
    if (seen.has(row.tourSlug)) continue;
    tourStats.push({ tourSlug: row.tourSlug, tourTitle: row.tourTitle || row.tourSlug, ...toSummary(row) });
  }
  tourStats.sort((a, b) => b.ratingCount - a.ratingCount || a.tourTitle.localeCompare(b.tourTitle));
  const published = stats.filter((row) => row.ratingCount > 0);
  const ratingCount = published.reduce((sum, row) => sum + row.ratingCount, 0);
  const commentCount = published.reduce((sum, row) => sum + row.commentCount, 0);
  const weighted = published.reduce((sum, row) => sum + row.averageScore * row.ratingCount, 0);
  const weight = (key: "avgPrice" | "avgService" | "avgOrganization" | "avgAccess") =>
    ratingCount ? published.reduce((sum, row) => sum + row[key] * row.ratingCount, 0) / ratingCount : 0;
  const overview: TourReviewOverview = {
    averageScore: ratingCount ? roundReviewScore(weighted / ratingCount) : 0,
    ratingCount,
    commentCount,
    avgPrice: roundReviewScore(weight("avgPrice")),
    avgService: roundReviewScore(weight("avgService")),
    avgOrganization: roundReviewScore(weight("avgOrganization")),
    avgAccess: roundReviewScore(weight("avgAccess")),
    pendingCount,
    hiddenCount,
    rejectedCount,
    reviewedTourCount: published.length,
  };
  return { overview, tourStats, reviews: reviews.map(toAdmin) };
}

function countsOf(summary: TourReviewSummary): TourReviewCounts {
  return {
    averageScore: summary.averageScore,
    ratingCount: summary.ratingCount,
    commentCount: summary.commentCount,
  };
}

/** Adds stored published counts onto catalog cards. Failure leaves the catalog unchanged. */
export async function attachTourReviewStats(catalog: ToursCatalog): Promise<ToursCatalog> {
  try {
    await ensureTourTables();
    const stats = await prisma.tourReviewStat.findMany();
    const bySlug = new Map(stats.map((row) => [row.tourSlug, toSummary(row)]));
    const tours: PublicTourOffer[] = catalog.tours.map((tour) => {
      const summary = tour.slug ? bySlug.get(tour.slug) : undefined;
      if (!summary || summary.ratingCount <= 0) return tour;
      return { ...tour, reviews: countsOf(summary) };
    });
    const places: TourPlaceCard[] = catalog.places.map((place) => {
      const here = tours.filter(
        (tour) => tour.reviews && tour.placeCodes.some((code) => place.keys.includes(code)),
      );
      const ratingCount = here.reduce((sum, tour) => sum + (tour.reviews?.ratingCount || 0), 0);
      if (ratingCount <= 0) return place;
      const commentCount = here.reduce((sum, tour) => sum + (tour.reviews?.commentCount || 0), 0);
      const weighted = here.reduce(
        (sum, tour) => sum + (tour.reviews?.averageScore || 0) * (tour.reviews?.ratingCount || 0),
        0,
      );
      return {
        ...place,
        reviews: { averageScore: roundReviewScore(weighted / ratingCount), ratingCount, commentCount },
      };
    });
    const seen = new Set<string>();
    let ratingCount = 0;
    let commentCount = 0;
    let weighted = 0;
    for (const tour of tours) {
      if (!tour.slug || !tour.reviews || seen.has(tour.slug)) continue;
      seen.add(tour.slug);
      ratingCount += tour.reviews.ratingCount;
      commentCount += tour.reviews.commentCount;
      weighted += tour.reviews.averageScore * tour.reviews.ratingCount;
    }
    return {
      places,
      tours,
      reviewTotals: {
        averageScore: ratingCount ? roundReviewScore(weighted / ratingCount) : 0,
        ratingCount,
        commentCount,
      },
    };
  } catch (error) {
    console.warn("[tour-reviews] catalog stats unavailable", error);
    return catalog;
  }
}
