import "server-only";

import {
  emptyCrossBorderReturnsData,
  type CrossBorderReturnsData,
} from "@/lib/catalog/cross-border-returns";
import { loadCrossBorderRouteIndex } from "@/lib/server/cross-border-route-index";

/**
 * Return places outside the pickup country from explicit one-way route prices
 * on Delivery (both directions). Needs a live car; the permission toggle is separate.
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
