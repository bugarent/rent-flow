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
