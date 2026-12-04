import "server-only";

import type { Prisma } from "@prisma/client";
import type { MappedCarModel } from "@/lib/catalog/car-models";
import { carMatchesMappedModels } from "@/lib/cars/category-mapping";
import { suggestCategorySlugForMakeModel, VEHICLE_CATEGORIES } from "@/lib/catalog/categories";
import { listHomepageCategories } from "@/lib/server/homepage-categories-store";

/** Prisma OR filter for cars whose make+model match any mapping (case-insensitive). */
export function prismaWhereForMappedModels(mapped: MappedCarModel[]): Prisma.CarWhereInput | null {
  if (mapped.length === 0) return null;
  return {
    OR: mapped.map((m) => ({
      AND: [
        { make: { equals: m.make, mode: "insensitive" as const } },
        { model: { equals: m.model, mode: "insensitive" as const } },
      ],
    })),
  };
}

export async function resolveCategorySlugForCar(make: string, model: string): Promise<string | null> {
  try {
    const categories = await listHomepageCategories();
    for (const category of categories) {
      if (category.isActive === false) continue;
      if (carMatchesMappedModels(make, model, category.mappedModels)) return category.slug;
    }
  } catch {
    /* fall through to built-ins */
  }
  return suggestCategorySlugForMakeModel(make, model);
}

/** Accept an explicit partner-selected slug when it is an active homepage or built-in class. */
export async function normalizePartnerCategorySlug(
  slug: string | null | undefined,
): Promise<string | null> {
  const value = String(slug || "").trim();
  if (!value) return null;
  try {
    const categories = await listHomepageCategories();
    const match = categories.find((c) => c.slug === value && c.isActive !== false);
    if (match?.slug) return match.slug;
  } catch {
    /* built-ins below */
  }
  const builtIn = VEHICLE_CATEGORIES.find((c) => c.id === value || c.name === value);
  return builtIn?.id ?? null;
}
