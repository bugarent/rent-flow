import { requireAdmin } from "@/lib/auth/guards";
import { TourPlaceCoversManager } from "@/components/admin/tour-place-covers-manager";
import { listTourCoverPlaces } from "@/lib/server/tour-place-covers-store";

export const dynamic = "force-dynamic";

export default async function AdminTourCoversPage() {
  await requireAdmin();
  const places = await listTourCoverPlaces();
  return <TourPlaceCoversManager places={places} />;
}
