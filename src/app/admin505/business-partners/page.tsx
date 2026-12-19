import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { ADMIN_BASE } from "@/lib/routes";

/** Business partners now live as a tab inside Partners. Query params are preserved. */
export default async function AdminBusinessPartnersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const params = new URLSearchParams();
  params.set("section", "business");
  for (const [key, value] of Object.entries(sp)) {
    if (key === "section") continue;
    const raw = Array.isArray(value) ? value[0] : value;
    if (raw) params.set(key, raw);
  }
  redirect(`${ADMIN_BASE}/partners?${params.toString()}`);
}
