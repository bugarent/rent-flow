import { tourUi } from "@/lib/tours/tour-ui";

export type TourReviewStatus = "PENDING" | "PUBLISHED" | "HIDDEN" | "REJECTED";

export type TourReviewScores = {
  scorePrice: number;
  scoreService: number;
  scoreOrganization: number;
  scoreAccess: number;
};

export type TourReviewCounts = {
  averageScore: number;
  ratingCount: number;
  commentCount: number;
};

export type TourReviewSummary = TourReviewCounts & {
  avgPrice: number;
  avgService: number;
  avgOrganization: number;
  avgAccess: number;
};

export type PublicTourReview = TourReviewScores & {
  id: string;
  authorName: string;
  locale: string;
  comment: string;
  scoreOverall: number;
  photoUrls: string[];
  createdAt: string;
};

export type TourReviewAdminRow = PublicTourReview & {
  tourSlug: string;
  tourTitle: string;
  status: TourReviewStatus;
  partnerId: string;
  partnerCode: string;
  bookingId: string;
};

export type TourReviewTourStat = TourReviewSummary & {
  tourSlug: string;
  tourTitle: string;
};

export type TourReviewOverview = TourReviewSummary & {
  pendingCount: number;
  hiddenCount: number;
  rejectedCount: number;
  reviewedTourCount: number;
};

export const EMPTY_REVIEW_SUMMARY: TourReviewSummary = {
  averageScore: 0,
  ratingCount: 0,
  commentCount: 0,
  avgPrice: 0,
  avgService: 0,
  avgOrganization: 0,
  avgAccess: 0,
};

export const TOUR_REVIEW_SCORE_MIN = 1;
export const TOUR_REVIEW_SCORE_MAX = 10;
export const TOUR_REVIEW_SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
export const TOUR_REVIEW_SCORES_DESC = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] as const;

export function clampReviewScore(value: unknown): number | null {
  const score = Number(value);
  if (!Number.isInteger(score) || score < TOUR_REVIEW_SCORE_MIN || score > TOUR_REVIEW_SCORE_MAX) return null;
  return score;
}

export function overallReviewScore(scores: TourReviewScores): number {
  const total = scores.scorePrice + scores.scoreService + scores.scoreOrganization + scores.scoreAccess;
  return Math.round((total / 4) * 10) / 10;
}

export function roundReviewScore(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value * 10) / 10;
}

export function reviewLevelLabel(locale: string, average: number, count: number): string {
  if (count <= 0 || average <= 0) {
    return tourUi(locale, "No ratings yet", "შეფასება ჯერ არ არის", "Оценок пока нет");
  }
  if (average >= 9) return tourUi(locale, "Excellent", "შესანიშნავი", "Отлично");
  if (average >= 8) return tourUi(locale, "Very good", "ძალიან კარგი", "Очень хорошо");
  if (average >= 7) return tourUi(locale, "Good", "კარგი", "Хорошо");
  if (average >= 6) return tourUi(locale, "Fair", "დამაკმაყოფილებელი", "Удовлетворительно");
  return tourUi(locale, "Poor", "სუსტი", "Слабо");
}

export function ratingCountLabel(locale: string, count: number): string {
  if (locale === "ka") return count === 1 ? "1 შეფასება" : `${count} შეფასება`;
  if (locale === "ru") {
    const n = count % 100;
    const n10 = n % 10;
    const word = n10 === 1 && n !== 11 ? "оценка" : n10 >= 2 && n10 <= 4 && (n < 12 || n > 14) ? "оценки" : "оценок";
    return `${count} ${word}`;
  }
  if (count === 1) return tourUi(locale, "1 rating", "1 შეფასება", "1 оценка");
  return tourUi(locale, "{n} ratings", "{n} შეფასება", "{n} оценок").replace("{n}", String(count));
}

export function commentCountLabel(locale: string, count: number): string {
  if (locale === "ka") return count === 1 ? "1 კომენტარი" : `${count} კომენტარი`;
  if (locale === "ru") {
    const n = count % 100;
    const n10 = n % 10;
    const word = n10 === 1 && n !== 11 ? "комментарий" : n10 >= 2 && n10 <= 4 && (n < 12 || n > 14) ? "комментария" : "комментариев";
    return `${count} ${word}`;
  }
  if (count === 1) return tourUi(locale, "1 comment", "1 კომენტარი", "1 комментарий");
  return tourUi(locale, "{n} comments", "{n} კომენტარი", "{n} комментариев").replace("{n}", String(count));
}

export function reviewCriterionLabel(locale: string, key: keyof TourReviewScores): string {
  if (key === "scorePrice") return tourUi(locale, "Price and quality", "ფასი და ხარისხი", "Цена и качество");
  if (key === "scoreService") return tourUi(locale, "Service", "სერვისი", "Сервис");
  if (key === "scoreOrganization") return tourUi(locale, "Organization", "ორგანიზება", "Организация");
  return tourUi(locale, "Accessibility", "ხელმისაწვდომობა", "Доступность");
}
