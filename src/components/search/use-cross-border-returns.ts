"use client";

import { useEffect, useState } from "react";
import {
  emptyCrossBorderReturnsData,
  parseCrossBorderReturnsData,
  type CrossBorderReturnsData,
} from "@/lib/catalog/cross-border-returns";

let pending: Promise<CrossBorderReturnsData> | null = null;

async function fetchData(): Promise<CrossBorderReturnsData> {
  try {
    const res = await fetch("/api/search-cross-border-returns", { cache: "no-store" });
    const data = (await res.json().catch(() => ({}))) as unknown;
    if (res.ok) return parseCrossBorderReturnsData(data);
  } catch {
    /* keep SSR / previous */
  }
  pending = null;
  return emptyCrossBorderReturnsData();
}

/**
 * Server map can arrive empty when the homepage soft-timed out. Always refresh
 * from the API so return places outside the selected country still appear.
 */
export function useCrossBorderReturns(
  serverData?: CrossBorderReturnsData | Record<string, string[]>,
): CrossBorderReturnsData {
  const server = parseCrossBorderReturnsData(serverData);
  const [loaded, setLoaded] = useState<CrossBorderReturnsData | null>(null);

  useEffect(() => {
    let cancelled = false;
    pending ??= fetchData();
    void pending.then((map) => {
      if (!cancelled) setLoaded(map);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loaded && Object.keys(loaded.returns).length) return loaded;
  if (Object.keys(server.returns).length) return server;
  return loaded ?? server;
}
