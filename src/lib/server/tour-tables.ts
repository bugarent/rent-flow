import { prisma } from "@/lib/prisma";

const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "tour_listings" (
    "id" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "partnerCode" TEXT NOT NULL DEFAULT 'TOUR-1112',
    "locationId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "countryIso2" TEXT NOT NULL,
    "countryName" TEXT NOT NULL,
    "locationName" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT '',
    "durationLabel" TEXT NOT NULL,
    "durationHours" DOUBLE PRECISION NOT NULL,
    "priceEur" DECIMAL(12,2) NOT NULL,
    "languages" JSONB NOT NULL,
    "timeslots" JSONB NOT NULL,
    "includedItems" JSONB NOT NULL,
    "notIncludedItems" JSONB NOT NULL,
    "itinerary" JSONB NOT NULL,
    "startPoint" TEXT NOT NULL,
    "endPoint" TEXT NOT NULL,
    "additionalInfo" TEXT NOT NULL DEFAULT '',
    "tickets" JSONB NOT NULL,
    "imageUrls" JSONB NOT NULL,
    "groupSize" INTEGER NOT NULL DEFAULT 16,
    "minPeople" INTEGER NOT NULL DEFAULT 2,
    "status" TEXT NOT NULL DEFAULT 'APPROVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tour_listings_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "tour_listings_slug_key" ON "tour_listings"("slug")`,
  `CREATE INDEX IF NOT EXISTS "tour_listings_locationId_idx" ON "tour_listings"("locationId")`,
  `CREATE INDEX IF NOT EXISTS "tour_listings_partnerId_status_idx" ON "tour_listings"("partnerId", "status")`,
  `CREATE TABLE IF NOT EXISTS "tour_bookings" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "bookingType" TEXT NOT NULL DEFAULT 'tour',
    "tourId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "partnerId" TEXT NOT NULL,
    "partnerCode" TEXT NOT NULL DEFAULT '',
    "tourTitle" TEXT NOT NULL,
    "locationName" TEXT NOT NULL,
    "tourDate" TEXT NOT NULL,
    "timeslot" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT '',
    "ticketTitle" TEXT NOT NULL DEFAULT '',
    "guests" INTEGER NOT NULL,
    "ticketLines" JSONB NOT NULL,
    "travelerNames" TEXT NOT NULL DEFAULT '',
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "specialRequirements" TEXT NOT NULL DEFAULT '',
    "totalEur" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tour_bookings_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "tour_bookings_reference_key" ON "tour_bookings"("reference")`,
  `CREATE INDEX IF NOT EXISTS "tour_bookings_status_createdAt_idx" ON "tour_bookings"("status", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "tour_bookings_partnerId_idx" ON "tour_bookings"("partnerId")`,
];

const REVIEW_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS "tour_reviews" (
    "id" TEXT NOT NULL,
    "tourSlug" TEXT NOT NULL,
    "tourTitle" TEXT NOT NULL DEFAULT '',
    "authorName" TEXT NOT NULL DEFAULT '',
    "locale" TEXT NOT NULL DEFAULT 'en',
    "comment" TEXT NOT NULL DEFAULT '',
    "scorePrice" INTEGER NOT NULL,
    "scoreService" INTEGER NOT NULL,
    "scoreOrganization" INTEGER NOT NULL,
    "scoreAccess" INTEGER NOT NULL,
    "scoreOverall" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tour_reviews_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "tour_reviews_tourSlug_status_createdAt_idx" ON "tour_reviews"("tourSlug", "status", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS "tour_review_stats" (
    "tourSlug" TEXT NOT NULL,
    "tourTitle" TEXT NOT NULL DEFAULT '',
    "averageScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "avgPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgService" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgOrganization" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "avgAccess" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tour_review_stats_pkey" PRIMARY KEY ("tourSlug")
  )`,
];

let ready: Promise<void> | null = null;

/** Create tour tables without `prisma db push`, which would drop the raw HostedFile table. */
export function ensureTourTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      const found = await prisma.$queryRawUnsafe<{ listings: string | null; bookings: string | null }[]>(
        `SELECT to_regclass('public.tour_listings')::text AS listings, to_regclass('public.tour_bookings')::text AS bookings`,
      );
      if (!found[0]?.listings || !found[0]?.bookings) {
        const tables = [STATEMENTS[0], STATEMENTS[4]];
        const indexes = STATEMENTS.filter((_, index) => index !== 0 && index !== 4);
        await Promise.all(tables.map((sql) => prisma.$executeRawUnsafe(sql)));
        await Promise.all(indexes.map((sql) => prisma.$executeRawUnsafe(sql)));
      }
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "cancelReason" TEXT NOT NULL DEFAULT ''`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "ticketsEur" DECIMAL(12,2) NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "startPriceEur" DECIMAL(12,2) NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "partnerDiscountPercent" INTEGER NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "siteDiscountPercent" INTEGER NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "depositPercent" INTEGER NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "onlineEur" DECIMAL(12,2) NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "cashDueEur" DECIMAL(12,2) NOT NULL DEFAULT 0`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT NOT NULL DEFAULT ''`,
      );
      await prisma.$executeRawUnsafe(
        `ALTER TABLE "tour_bookings" ADD COLUMN IF NOT EXISTS "paymentOrderId" TEXT NOT NULL DEFAULT ''`,
      );
      await Promise.all(REVIEW_STATEMENTS.map((sql) => prisma.$executeRawUnsafe(sql)));
    })().catch((error: unknown) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}
