/** Country-cabinet clone applications: a second (or Nth) fleet under the same login. */

export type CountryCabinetStatus = "PENDING" | "APPROVED" | "REJECTED";

export type CountryCabinetSnapshot = {
  firstName: string;
  lastName: string;
  officeCountry: string;
  address: string;
  clientLanguages: string[];
  countryIso2: string;
  phone: string;
  phoneCountryIso2: string;
  messengers: string[];
  secondaryPhone: string;
  secondaryPhoneCountryIso2: string;
  secondaryMessengers: string[];
  website: string;
  noWebsite: boolean;
};

export type CountryCabinetApplication = {
  id: string;
  parentPartnerId: string;
  parentEmail: string;
  parentCompanyName: string;
  status: CountryCabinetStatus;
  countryIso2: string;
  snapshot: CountryCabinetSnapshot;
  childPartnerId: string | null;
  rejectionNote: string | null;
  unreadForAdmin: number;
  createdAt: string;
  updatedAt: string;
};

export function normalizeCabinetIso2(value: unknown): string {
  const iso = String(value || "")
    .trim()
    .toUpperCase();
  return /^[A-Z]{2}$/.test(iso) ? iso : "";
}

/** Country tabs stay individual until more than two approved cabinets exist (parent home + clones). */
export const COUNTRY_CABINET_DROPDOWN_AFTER = 2;

export function countryCabinetNavMode(approvedCount: number): "tabs" | "dropdown" {
  return approvedCount > COUNTRY_CABINET_DROPDOWN_AFTER ? "dropdown" : "tabs";
}
