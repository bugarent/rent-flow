import "server-only";

import {
  emptyCrossBorderReturnsData,
  type CrossBorderReturnsData,
} from "@/lib/catalog/cross-border-returns";
import { loadCrossBorderRouteIndex } from "@/lib/server/cross-border-route-index";

/**
 * Return places outside the pickup country: only pairs the partner saved under
 * “return shows only other-country places”, with border-crossing switched on
 * and a live car on the platform.
 */
export async function getCrossBorderReturnPlaces(): Promise<CrossBorderReturnsData> {
  try {
    const index = await loadCrossBorderRouteIndex();
    return { returns: index.returnMap, fees: index.feeMap };
  } catch (error) {
    console.warn("[cross-border-returns] unavailable", error);
    return emptyCrossBorderReturnsData();
  }
}
