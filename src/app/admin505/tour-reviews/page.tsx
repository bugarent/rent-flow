import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { ADMIN_BASE } from "@/lib/routes";

/** Tour ratings now live under Partners → Reviews → Tour ratings. */
export default async function AdminTourReviewsPage() {
  await requireAdmin();
  redirect(`${ADMIN_BASE}/partners?section=reviews&reviewKind=tours`);
}
