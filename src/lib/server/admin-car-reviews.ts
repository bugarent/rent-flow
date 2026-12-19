import "server-only";

import { prisma } from "@/lib/prisma";
import { dbOfflineMessage, isDbOfflineError, shortPrismaError } from "@/lib/server/db-errors";
import type { ModerationReviewView } from "@/components/admin/admin-car-reviews-panel";

export async function loadAdminCarReviews(): Promise<{
  reviews: ModerationReviewView[];
  dbOffline: boolean;
  queryError: string;
}> {
  try {
    const rows = await prisma.review.findMany({
      orderBy: { createdAt: "desc" },
    });

    const authorIds = [...new Set(rows.map((r) => r.authorId).filter(Boolean))];
    const partnerIds = [...new Set(rows.map((r) => r.partnerId).filter(Boolean))];
    const carIds = [...new Set(rows.map((r) => r.carId).filter(Boolean))];

    const [authors, partners, cars] = await Promise.all([
      authorIds.length
        ? prisma.user.findMany({
            where: { id: { in: authorIds } },
            select: { id: true, firstName: true, lastName: true },
          })
        : Promise.resolve([]),
      partnerIds.length
        ? prisma.partner.findMany({
            where: { id: { in: partnerIds } },
            select: { id: true, companyName: true },
          })
        : Promise.resolve([]),
      carIds.length
        ? prisma.car.findMany({
            where: { id: { in: carIds } },
            select: { id: true, make: true, model: true },
          })
        : Promise.resolve([]),
    ]);

    const authorById = new Map(authors.map((a) => [a.id, a]));
    const partnerById = new Map(partners.map((p) => [p.id, p]));
    const carById = new Map(cars.map((c) => [c.id, c]));

    return {
      reviews: rows.map((r) => {
        const author = authorById.get(r.authorId);
        const partner = partnerById.get(r.partnerId);
        const car = carById.get(r.carId);
        return {
          id: r.id,
          vehicleQuality: r.vehicleQuality,
          hostCommunication: r.hostCommunication,
          deliveryServiceQuality: r.deliveryServiceQuality,
          averageRating: r.averageRating,
          comment: r.comment,
          status: r.status,
          partnerName: partner?.companyName ?? "—",
          authorName: author ? `${author.firstName} ${author.lastName}`.trim() : "—",
          carLabel: car ? `${car.make} ${car.model}`.trim() : "—",
        };
      }),
      dbOffline: false,
      queryError: "",
    };
  } catch (error) {
    console.error("[admin/car reviews]", error);
    const dbOffline = isDbOfflineError(error);
    return {
      reviews: [],
      dbOffline,
      queryError: dbOffline ? dbOfflineMessage("Review") : shortPrismaError(error),
    };
  }
}
