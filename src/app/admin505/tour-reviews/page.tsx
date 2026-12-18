import { requireAdmin } from "@/lib/auth/guards";
import { TourReviewsManager } from "@/components/admin/tour-reviews-manager";
import { listCatalogTours } from "@/lib/server/tour-listings-store";
import { loadAdminTourReviews } from "@/lib/server/tour-reviews-store";

export const dynamic = "force-dynamic";

export default async function AdminTourReviewsPage() {
  await requireAdmin();
  const tours = await listCatalogTours();
  const data = await loadAdminTourReviews(tours.map((tour) => ({ slug: tour.slug, title: tour.title })));
  return <TourReviewsManager initial={data} />;
}
