"use client";

import { useEffect, useState } from "react";
import {
  rememberCabinetSwitch,
  type CabinetSwitchChrome,
  type CabinetSwitchSeed,
} from "@/lib/partners/cabinet-switch-seed";

/** Server-provided switch state, updated when a slow database answers after the page. */
export function useCabinetSwitchSeed(chrome: CabinetSwitchChrome | null): CabinetSwitchSeed | null {
  const [seed, setSeed] = useState<CabinetSwitchSeed | null>(chrome?.seed ?? null);

  useEffect(() => {
    if (!chrome) return;
    if (chrome.fresh && chrome.seed) {
      rememberCabinetSwitch(chrome.scope, chrome.seed);
      return;
    }
    if (!chrome.pending) return;
    let cancelled = false;
    Promise.resolve(chrome.pending).then(
      (next) => {
        if (cancelled || !next) return;
        rememberCabinetSwitch(chrome.scope, next);
        setSeed(next);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [chrome]);

  return seed;
}
