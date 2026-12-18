/** Public tours page shapes. Safe to import from client components. */
export type TourPlaceCard = {
  code: string;
  label: string;
  country: string;
  countryIso2: string;
  kind: "city" | "airport";
  imageUrl: string;
  tourCount: number;
  /** Location id, IATA and city code, used only to match offers. */
  keys: string[];
};

export type PublicTourOffer = {
  id: string;
  title: string;
  summary: string;
  dayCount: number;
  imageUrl: string;
  priceFromEur: number | null;
  /** True when `priceFromEur` is the price for one person. */
  pricePerPerson: boolean;
  groupSize: number | null;
  minPeople: number | null;
  placeCodes: string[];
};

export type ToursCatalog = {
  places: TourPlaceCard[];
  tours: PublicTourOffer[];
};
