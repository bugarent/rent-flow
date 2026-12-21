import { requireAdmin } from "@/lib/auth/guards";
import { AdminCarsPanel } from "@/components/admin/admin-cars-panel";
import { loadAdminCarRows } from "@/lib/server/load-admin-cars";
import { listAdminTourCarIds } from "@/lib/server/load-admin-tours";

export const dynamic = "force-dynamic";

export default async function AdminCarsPage() {
  await requireAdmin();
  const [{ cars, dbOffline }, tourCarIds] = await Promise.all([loadAdminCarRows(), listAdminTourCarIds()]);
  const onlyCars = cars.filter((car) => !tourCarIds.has(car.id));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <AdminCarsPanel cars={onlyCars} dbOffline={dbOffline} />
    </div>
  );
}
