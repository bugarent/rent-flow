import "server-only";

import { VEHICLE_CATEGORIES, VEHICLE_CATEGORY_ORDER } from "@/lib/catalog/categories";
import { listHomepageCategories } from "@/lib/server/homepage-categories-store";

export type PartnerCarCategoryOption = { id: string; slug: string; name: string };

const BUILT_IN: PartnerCarCategoryOption[] = VEHICLE_CATEGORIES.map((c) => ({
  id: c.id,
  slug: c.id,
  name: c.name,
}));

function sortCategoryOptions(rows: PartnerCarCategoryOption[]): PartnerCarCategoryOption[] {
  const rank = new Map<string, number>(VEHICLE_CATEGORY_ORDER.map((slug, index) => [slug, index]));
  return [...rows].sort((a, b) => {
    const ra = rank.get(a.slug) ?? 1000;
    const rb = rank.get(b.slug) ?? 1000;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Active categories for the partner car form. Always includes the standard rental
 * classes (Mini, Economy, Compact, SUV, …). Homepage/admin custom categories are
 * merged on top so the dropdown never collapses to an empty “Select”.
 */
export async function listPartnerCarCategoryOptions(): Promise<PartnerCarCategoryOption[]> {
  const bySlug = new Map<string, PartnerCarCategoryOption>();
  for (const row of BUILT_IN) bySlug.set(row.slug, row);
  try {
    const rows = await listHomepageCategories();
    for (const c of rows) {
      if (c.isActive === false || !c.slug) continue;
      bySlug.set(c.slug, {
        id: String(c.id || c.slug),
        slug: c.slug,
        name: c.name || c.slug,
      });
    }
  } catch {
    /* built-ins already loaded */
  }
  const list = sortCategoryOptions([...bySlug.values()]);
  return list.length ? list : BUILT_IN;
}

/** True when a slug is a known built-in rental class or an active homepage category. */
export async function isKnownPartnerCategorySlug(slug: string | null | undefined): Promise<boolean> {
  const value = String(slug || "").trim();
  if (!value) return false;
  if (VEHICLE_CATEGORIES.some((c) => c.id === value)) return true;
  try {
    const rows = await listHomepageCategories();
    return rows.some((c) => c.slug === value && c.isActive !== false);
  } catch {
    return VEHICLE_CATEGORIES.some((c) => c.id === value);
  }
}
