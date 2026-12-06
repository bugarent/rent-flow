import type { PartnerCompanySettings } from "@/lib/partners/company-settings";

/**
 * Identity fields that stay identical across every country cabinet under one login.
 * Delivery countries/locations stay per-cabinet (fleet geography).
 */
export const SHARED_PERSONAL_INFO_FIELDS = [
  "title",
  "firstName",
  "lastName",
  "legalName",
  "centralOffice",
  "address",
  "clientLanguages",
  "logoUrl",
  "primaryPhone",
  "secondaryPhone",
  "primaryMessengers",
  "secondaryMessengers",
  "email",
  "website",
] as const satisfies readonly (keyof PartnerCompanySettings)[];

export type SharedPersonalInfoField = (typeof SHARED_PERSONAL_INFO_FIELDS)[number];

/** Overlay shared personal fields from `source` onto `target` (fleet/pricing untouched). */
export function mergeSharedPersonalInfo(
  target: PartnerCompanySettings,
  source: PartnerCompanySettings,
): PartnerCompanySettings {
  const next: PartnerCompanySettings = { ...target };
  for (const key of SHARED_PERSONAL_INFO_FIELDS) {
    (next as Record<string, unknown>)[key] = source[key];
  }
  return next;
}

export function pickSharedPersonalInfo(
  settings: PartnerCompanySettings,
): Pick<PartnerCompanySettings, SharedPersonalInfoField> {
  const out = {} as Pick<PartnerCompanySettings, SharedPersonalInfoField>;
  for (const key of SHARED_PERSONAL_INFO_FIELDS) {
    (out as Record<string, unknown>)[key] = settings[key];
  }
  return out;
}
