import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { ADMIN_BASE } from "@/lib/routes";

/** Tour covers now live as a collapsible section on the homepage tab. */
export default async function AdminTourCoversPage() {
  await requireAdmin();
  redirect(`${ADMIN_BASE}?section=tour-covers#tour-covers`);
}
