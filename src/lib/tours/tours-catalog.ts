import type { TourReviewCounts } from "@/lib/tours/tour-review-types";

/** Public tours page shapes. Safe to import from client components. */
export type { TourReviewCounts };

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
  reviews?: TourReviewCounts;
};

export type PublicTourOffer = {
  id: string;
  title: string;
  summary: string;
  dayCount: number;
  durationLabel?: string;
  imageUrl: string;
  priceFromEur: number | null;
  /** Shown as € when the tour is priced in euros for the dedicated catalog. */
  priceEur?: number | null;
  slug?: string;
  /** True when `priceFromEur` is the price for one person. */
  pricePerPerson: boolean;
  groupSize: number | null;
  minPeople: number | null;
  placeCodes: string[];
  /** Start/transfer fee in EUR for each place code this tour can begin from. */
  startPricesEur?: Record<string, number>;
  reviews?: TourReviewCounts;
};

export type ToursCatalog = {
  places: TourPlaceCard[];
  tours: PublicTourOffer[];
  reviewTotals?: TourReviewCounts;
};
