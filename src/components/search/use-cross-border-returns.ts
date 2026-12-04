"use client";

import { useEffect, useState } from "react";
import type { CrossBorderReturnMap } from "@/lib/catalog/cross-border-returns";

let pending: Promise<CrossBorderReturnMap> | null = null;

async function fetchMap(): Promise<CrossBorderReturnMap> {
  try {
    const res = await fetch("/api/search-cross-border-returns", { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as unknown;
    if (res.ok && data && typeof data === "object" && !Array.isArray(data)) {
      return data as CrossBorderReturnMap;
    }
  } catch {
    /* keep SSR / previous */
  }
  pending = null;
  return {};
}

/**
 * Server map can arrive empty when the homepage soft-timed out. Always refresh
 * from the API so return places outside the selected country still appear.
 */
export function useCrossBorderReturns(serverMap?: CrossBorderReturnMap): CrossBorderReturnMap {
  const [loaded, setLoaded] = useState<CrossBorderReturnMap | null>(null);

  useEffect(() => {
    let cancelled = false;
    pending ??= fetchMap();
    void pending.then((map) => {
      if (!cancelled) setLoaded(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loaded && Object.keys(loaded).length) return loaded;
  if (serverMap && Object.keys(serverMap).length) return serverMap;
  return loaded ?? serverMap ?? {};
}
