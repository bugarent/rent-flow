export type AdminTourCard = {
  slug: string;
  title: string;
  summary: string;
  locationName: string;
  countryName: string;
  durationLabel: string;
  priceEur: number;
  imageUrl: string;
  imageAlt: string;
  moderationStatus?: string;
  rejectionNote?: string;
};

/** Tours of the tours cabinet attached to a car partner. */
export type FleetTourCabinetView = {
  partnerId: string;
  partnerCode: string;
  tours: AdminTourCard[];
};

export type AdminCarCard = {
  id: string;
  title: string;
  make: string;
  model: string;
  year: number;
  status: string;
  photoUrl?: string | null;
  country?: string;
  bodyType?: string;
};

/** Cars of the car cabinet that shares an account with a tour partner. */
export type TourFleetCabinetView = {
  partnerId: string;
  partnerCode: string;
  cars: AdminCarCard[];
};
