"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { TourOfferState } from "@/lib/partners/tour-offer-state";

const TourOfferSeedContext = createContext<TourOfferState | null>(null);

export function TourOfferSeedProvider({ seed, children }: { seed: TourOfferState | null; children: ReactNode }) {
  return <TourOfferSeedContext.Provider value={seed}>{children}</TourOfferSeedContext.Provider>;
}

export function useTourOfferSeed() {
  return useContext(TourOfferSeedContext);
}
