import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { ADMIN_BASE } from "@/lib/routes";

/** Tour bookings now live as an isolated tab under Bookings. */
export default async function AdminTourBookingsPage() {
  await requireAdmin();
  redirect(`${ADMIN_BASE}/bookings?kind=tours`);
}
