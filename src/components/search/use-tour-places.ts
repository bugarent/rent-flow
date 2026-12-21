"use client";

import { useEffect, useState } from "react";

export type HeroTourPlace = {
  code: string;
  label: string;
  country: string;
  countryIso2: string;
  tourCount: number;
};

let cached: HeroTourPlace[] | null = null;
let inflight: Promise<HeroTourPlace[]> | null = null;

function loadTourPlaces(): Promise<HeroTourPlace[]> {
  if (cached) return Promise.resolve(cached);
  if (!inflight) {
    inflight = fetch("/api/tours/places", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { places: [] }))
      .then((data: { places?: HeroTourPlace[] }) => {
        const places = Array.isArray(data.places) ? data.places : [];
        if (places.length) cached = places;
        return places;
      })
      .catch(() => [] as HeroTourPlace[])
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Tour destinations, fetched once and only while `enabled` (the Tours tab is open). */
export function useTourPlaces(enabled: boolean) {
  const [places, setPlaces] = useState<HeroTourPlace[]>(() => cached ?? []);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled || places.length) return;
    let alive = true;
    setLoading(true);
    void loadTourPlaces().then((rows) => {
      if (!alive) return;
      setPlaces(rows);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [enabled, places.length]);
  return { places, loading };
}

/** Starts the fetch early (hover / focus on the Tours tab) so the list is ready when it opens. */
export function warmTourPlaces() {
  void loadTourPlaces();
}
