import "server-only";

import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { sendPartnerMail } from "@/lib/mail";
import { ensureTourTables } from "@/lib/server/tour-tables";
import { getCatalogTour, listCatalogTours } from "@/lib/server/tour-listings-store";
import {
  createTourReview,
  getTourReviewSummary,
  listPublishedTourReviews,
  TourReviewError,
} from "@/lib/server/tour-reviews-store";
import type { PublicTourReview, TourReviewScores, TourReviewSummary } from "@/lib/tours/tour-review-types";
import { tourUi } from "@/lib/tours/tour-ui";

const TOKEN_RE = /^[a-f0-9]{32,64}$/;

export type TourReviewInviteView = {
  token: string;
  tourSlug: string;
  tourTitle: string;
  guestName: string;
  locale: string;
  ended: boolean;
  submitted: boolean;
  summary: TourReviewSummary;
  reviews: PublicTourReview[];
};

function siteOrigin() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://rentairportcars.com").replace(/\/$/, "");
}

function newReviewToken() {
  return randomBytes(24).toString("hex");
}

function tbilisiNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Tbilisi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function tourHasEnded(tourDate: string, timeslot: string, durationHours: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tourDate)) return false;
  const now = tbilisiNow();
  if (tourDate < now.date) return true;
  if (tourDate > now.date) return false;
  const time = /^\d{2}:\d{2}$/.test(timeslot) ? timeslot : "09:00";
  const [hour, minute] = time.split(":").map(Number);
  const end = hour * 60 + minute + Math.round(Math.max(1, durationHours || 2) * 60);
  return now.minutes >= end;
}

async function durationHoursForBooking(tourId: string, tourTitle: string) {
  try {
    const listing = await prisma.tourListing.findUnique({ where: { id: tourId } });
    if (listing?.durationHours) return listing.durationHours;
  } catch {
    /* catalog fallback below */
  }
  const tours = await listCatalogTours().catch(() => []);
  return tours.find((tour) => tour.id === tourId || tour.title === tourTitle)?.durationHours || 2;
}

async function slugForBooking(tourId: string, tourTitle: string) {
  try {
    const listing = await prisma.tourListing.findUnique({ where: { id: tourId }, select: { slug: true } });
    if (listing?.slug) return listing.slug;
  } catch {
    /* catalog fallback below */
  }
  const tours = await listCatalogTours().catch(() => []);
  return tours.find((tour) => tour.id === tourId || tour.title === tourTitle)?.slug || "";
}

function inviteLocale(language: string) {
  const value = language.trim().toLowerCase();
  if (value === "ka" || value.includes("ქართ") || value.includes("georgian")) return "ka";
  if (value === "ru" || value.includes("рус") || value.includes("russian")) return "ru";
  if (value === "de" || value.includes("german") || value.includes("deutsch")) return "de";
  if (value === "es" || value.includes("spanish") || value.includes("español")) return "es";
  if (value === "fr" || value.includes("french") || value.includes("français")) return "fr";
  if (value === "it" || value.includes("italian") || value.includes("italiano")) return "it";
  if (value === "nl" || value.includes("dutch") || value.includes("nederlands")) return "nl";
  if (value === "pl" || value.includes("polish") || value.includes("polski")) return "pl";
  if (value === "tr" || value.includes("turkish") || value.includes("türk")) return "tr";
  if (value === "ar" || value.includes("arabic")) return "ar";
  if (value === "zh" || value.includes("chinese")) return "zh";
  if (value === "ko" || value.includes("korean")) return "ko";
  if (value === "th" || value.includes("thai")) return "th";
  return "en";
}

function inviteCopy(locale: string, guest: string, tourTitle: string, url: string) {
  if (locale === "ka") {
    return {
      subject: `შეაფასეთ ტური: ${tourTitle}`,
      text: [
        `გამარჯობა ${guest || ""},`.trim(),
        "",
        `თქვენი ტური „${tourTitle}“ დასრულდა.`,
        "გთხოვთ გახსნათ ეს ბმული, შეაფასოთ ტური, დაწეროთ კომენტარი და სურვილის შემთხვევაში ატვირთოთ ფოტოები:",
        "",
        url,
        "",
        "შეფასება გამოქვეყნდება შემოწმების შემდეგ.",
      ].join("\n"),
    };
  }
  if (locale === "ru") {
    return {
      subject: `Оцените тур: ${tourTitle}`,
      text: [
        `Здравствуйте ${guest || ""},`.trim(),
        "",
        `Ваш тур «${tourTitle}» завершён.`,
        "Откройте эту ссылку, поставьте оценку, напишите комментарий и при желании загрузите фото:",
        "",
        url,
        "",
        "Отзыв появится после проверки.",
      ].join("\n"),
    };
  }
  const fill = (template: string) =>
    template.replaceAll("{title}", tourTitle).replaceAll("{guest}", guest || "");
  return {
    subject: fill(tourUi(locale, "Rate your tour: {title}", "შეაფასეთ ტური: {title}", "Оцените тур: {title}")),
    text: [
      fill(tourUi(locale, "Hello {guest},", "გამარჯობა {guest},", "Здравствуйте {guest},")).trim(),
      "",
      fill(tourUi(locale, "Your tour “{title}” is finished.", "თქვენი ტური „{title}“ დასრულდა.", "Ваш тур «{title}» завершён.")),
      tourUi(
        locale,
        "Open this link to rate the tour, write a comment, and upload photos if you wish:",
        "გთხოვთ გახსნათ ეს ბმული, შეაფასოთ ტური, დაწეროთ კომენტარი და სურვილის შემთხვევაში ატვირთოთ ფოტოები:",
        "Откройте эту ссылку, поставьте оценку, напишите комментарий и при желании загрузите фото:",
      ),
      "",
      url,
      "",
      tourUi(
        locale,
        "The review appears after it is checked.",
        "შეფასება გამოქვეყნდება შემოწმების შემდეგ.",
        "Отзыв появится после проверки.",
      ),
    ].join("\n"),
  };
}

async function bookingByToken(token: string) {
  if (!TOKEN_RE.test(token)) return null;
  await ensureTourTables();
  const rows = await prisma.$queryRaw<
    Array<{
      id: string;
      tourId: string;
      partnerId: string;
      partnerCode: string;
      tourTitle: string;
      tourDate: string;
      timeslot: string;
      language: string;
      firstName: string;
      lastName: string;
      email: string;
      status: string;
      reviewToken: string;
      reviewSubmittedAt: Date | null;
    }>
  >`
    SELECT id, "tourId", "partnerId", "partnerCode", "tourTitle", "tourDate", timeslot, language,
           "firstName", "lastName", email, status, "reviewToken", "reviewSubmittedAt"
    FROM tour_bookings WHERE "reviewToken" = ${token} LIMIT 1
  `;
  return rows[0] || null;
}

export async function getTourReviewInvite(token: string): Promise<TourReviewInviteView | null> {
  const booking = await bookingByToken(token);
  if (!booking) return null;
  const slug = await slugForBooking(booking.tourId, booking.tourTitle);
  const tour = slug ? await getCatalogTour(slug) : null;
  const durationHours = tour?.durationHours || (await durationHoursForBooking(booking.tourId, booking.tourTitle));
  const ended =
    booking.status === "CONFIRMED" && tourHasEnded(booking.tourDate, booking.timeslot, durationHours);
  const [summary, reviews] = await Promise.all([
    slug ? getTourReviewSummary(slug) : Promise.resolve(await getTourReviewSummary("")),
    slug ? listPublishedTourReviews(slug) : Promise.resolve([]),
  ]);
  return {
    token,
    tourSlug: slug,
    tourTitle: tour?.title || booking.tourTitle,
    guestName: `${booking.firstName} ${booking.lastName}`.trim(),
    locale: inviteLocale(booking.language),
    ended,
    submitted: Boolean(booking.reviewSubmittedAt),
    summary,
    reviews,
  };
}

export async function assertTourReviewInviteOpen(token: string) {
  const booking = await bookingByToken(token);
  if (!booking) throw new TourReviewError("Review link not found.", 404);
  if (booking.status !== "CONFIRMED") throw new TourReviewError("This booking cannot be reviewed.", 403);
  if (booking.reviewSubmittedAt) throw new TourReviewError("This review was already sent.", 409);
  const durationHours = await durationHoursForBooking(booking.tourId, booking.tourTitle);
  if (!tourHasEnded(booking.tourDate, booking.timeslot, durationHours)) {
    throw new TourReviewError("The review link opens after the tour ends.", 403);
  }
  return booking;
}

export async function submitTourReviewInvite(input: {
  token: string;
  locale: string;
  comment: string;
  scores: TourReviewScores;
  photoUrls: string[];
}) {
  const booking = await assertTourReviewInviteOpen(input.token);
  const slug = await slugForBooking(booking.tourId, booking.tourTitle);
  const tour = slug ? await getCatalogTour(slug) : null;
  if (!tour) throw new TourReviewError("Tour not found.", 404);
  const prefix = `/uploads/tour-review-photos/${input.token.slice(0, 12)}-`;
  const photoUrls = input.photoUrls.filter((url) => url.startsWith(prefix)).slice(0, 6);
  const review = await createTourReview({
    tourSlug: tour.slug,
    tourTitle: tour.title,
    authorName: `${booking.firstName} ${booking.lastName}`.trim(),
    locale: input.locale === "ka" || input.locale === "ru" ? input.locale : inviteLocale(booking.language),
    comment: input.comment,
    scores: input.scores,
    status: "PENDING",
    photoUrls,
    partnerId: booking.partnerId,
    partnerCode: booking.partnerCode,
    bookingId: booking.id,
  });
  await prisma.tourBooking.update({
    where: { id: booking.id },
    data: { reviewSubmittedAt: new Date() },
  });
  return review;
}

export async function sendDueTourReviewInvites() {
  await ensureTourTables();
  const rows = await prisma.tourBooking.findMany({
    where: {
      status: "CONFIRMED",
      reviewSubmittedAt: null,
      reviewInviteSentAt: null,
      email: { not: "" },
    },
    orderBy: { tourDate: "asc" },
    take: 40,
  });
  let sent = 0;
  let skipped = 0;
  for (const booking of rows) {
    const durationHours = await durationHoursForBooking(booking.tourId, booking.tourTitle);
    if (!tourHasEnded(booking.tourDate, booking.timeslot, durationHours)) {
      skipped += 1;
      continue;
    }
    const token = booking.reviewToken || newReviewToken();
    if (!booking.reviewToken) {
      await prisma.tourBooking.update({ where: { id: booking.id }, data: { reviewToken: token } });
    }
    const locale = inviteLocale(booking.language);
    const url = `${siteOrigin()}/tours/review/${token}`;
    const guest = `${booking.firstName} ${booking.lastName}`.trim();
    const copy = inviteCopy(locale, guest, booking.tourTitle, url);
    const mail = await sendPartnerMail({
      to: booking.email,
      subject: copy.subject,
      text: copy.text,
      html: `<p>${copy.text.replace(/\n/g, "<br/>")}</p>`,
      event: "CUSTOMER_NOTICE",
      payload: { tourReviewInvite: true, bookingId: booking.id, reference: booking.reference },
    });
    if (!mail.sent) {
      skipped += 1;
      continue;
    }
    await prisma.tourBooking.update({
      where: { id: booking.id },
      data: { reviewInviteSentAt: new Date(), reviewToken: token },
    });
    sent += 1;
  }
  return { checked: rows.length, sent, skipped };
}
