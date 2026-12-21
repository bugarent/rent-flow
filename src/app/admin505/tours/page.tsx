import { requireAdmin } from "@/lib/auth/guards";
import { AdminToursPanel } from "@/components/admin/admin-tours-panel";
import { loadAdminTourRows } from "@/lib/server/load-admin-tours";

export const dynamic = "force-dynamic";

export default async function AdminToursPage() {
  await requireAdmin();
  const { tours, dbOffline } = await loadAdminTourRows();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <AdminToursPanel tours={tours} dbOffline={dbOffline} />
    </div>
  );
}
