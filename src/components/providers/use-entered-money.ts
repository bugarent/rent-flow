"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  parseEnteredMoneyMap,
  setClientEnteredMoney,
  type EnteredMoney,
  type EnteredMoneyMap,
} from "@/lib/partners/entered-money";

const EMPTY: EnteredMoneyMap = {};

/** Keeps the partner's typed amounts and saves new ones in the background. */
export function useEnteredMoney(initial: EnteredMoneyMap | null | undefined, enabled: boolean) {
  const [map, setMap] = useState<EnteredMoneyMap>(initial ?? EMPTY);
  const mapRef = useRef(map);
  const pending = useRef<EnteredMoneyMap>({});
  const timer = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timer.current != null) window.clearTimeout(timer.current);
    timer.current = null;
    const entries = pending.current;
    if (!Object.keys(entries).length) return;
    pending.current = {};
    void fetch("/api/partners/entered-money", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
      keepalive: true,
    })
      .then((res) => {
        if (!res.ok) throw new Error("save failed");
      })
      .catch(() => {
        pending.current = { ...entries, ...pending.current };
      });
  }, []);

  const save = useCallback(
    (key: string, entry: EnteredMoney) => {
      mapRef.current = { ...mapRef.current, [key]: entry };
      pending.current[key] = entry;
      setMap(mapRef.current);
      if (timer.current != null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 400);
    },
    [flush],
  );

  // Layout effects run before children's passive effects that read the registry.
  useLayoutEffect(() => {
    if (enabled) setClientEnteredMoney(mapRef.current, save);
  }, [enabled, save]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    if (!initial) {
      void fetch("/api/partners/entered-money", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { entries?: unknown } | null) => {
          if (cancelled || !data) return;
          mapRef.current = { ...parseEnteredMoneyMap(data.entries), ...mapRef.current };
          setClientEnteredMoney(mapRef.current, save);
          setMap(mapRef.current);
        })
        .catch(() => undefined);
    }
    window.addEventListener("pagehide", flush);
    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", flush);
      flush();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, save, flush]);

  return map;
}
