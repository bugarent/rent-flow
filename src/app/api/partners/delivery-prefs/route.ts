import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { prisma } from "@/lib/prisma";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import {
  ensureDeliveryLocationByCode,
  listPartnerCountryDeliveryLocations,
  syncPartnerEnabledDeliveryLocationIds,
} from "@/lib/server/delivery-locations";
import { deliveryAddOptionsByCountry } from "@/lib/server/partner-delivery-options";
import {
  capFreeAfterDays,
  hasDeliveryPriceLimit,
  normalizeDeliveryPrice,
  type DeliveryLocationView,
} from "@/lib/delivery/pricing";
import { resetLegacyAutoDeliveryLimits } from "@/lib/server/delivery-price-limit";
import { StoreUnavailableError } from "@/lib/server/durable-fs";
import { syncPartnerDeliveryPricesToListings } from "@/lib/server/partner-delivery-listing-sync";
import {
  readPartnerDeliveryPrefs,
  writePartnerDeliveryPrefs,
  type PartnerDeliveryPref,
} from "@/lib/server/partner-delivery-prefs-store";
import { readPartnerCrossBorderRoutes } from "@/lib/server/partner-cross-border-routes-store";
import {
  isPartnerCrossBorderEnabled,
  setPartnerCrossBorderEnabled,
} from "@/lib/server/partner-extras-prefs-store";
import { resolveCompanySettings, readCompanySettingsFile } from "@/lib/server/partner-company-settings-store";
import { DEFAULT_PARTNER_PRICING_CURRENCY } from "@/lib/partners/company-settings";
import { runAfterResponse } from "@/lib/server/after-response";

async function resolvePartnerId(userId: string, email?: string | null): Promise<string> {
  try {
    const { resolveActivePartner } = await import("@/lib/server/active-partner");
    const active = await resolveActivePartner(userId, email);
    if (active?.id) return active.id;
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  try {
    const partner = await prisma.partner.findUnique({ where: { userId } });
    if (partner?.id) return partner.id;
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  const local = loadLocalPartner();
  if (userId === LOCAL_PARTNER_ID || local?.id === userId || (email && local?.email === email)) {
    return LOCAL_PARTNER_ID;
  }
  return userId || LOCAL_PARTNER_ID;
}

async function partnerPricingCurrency(partnerId: string): Promise<string> {
  try {
    const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
    if (partner) {
      const settings = await resolveCompanySettings(partner);
      return settings.pricingCurrency || DEFAULT_PARTNER_PRICING_CURRENCY;
    }
  } catch {
    /* file */
  }
  const file = await readCompanySettingsFile(partnerId);
  return file?.pricingCurrency || DEFAULT_PARTNER_PRICING_CURRENCY;
}

function panelItems(
  catalog: DeliveryLocationView[],
  prefs: PartnerDeliveryPref[],
  selectedIds: string[],
) {
  const prefById = new Map(prefs.map((p) => [p.deliveryLocationId, p]));
  const selected = new Set(selectedIds);
  return catalog.map((loc) => {
    const pref = prefById.get(loc.id);
    const { priceEur } = normalizeDeliveryPrice(loc.maxDeliveryPriceEur, pref?.priceEur ?? 0);
    const { freeAfterDays } = capFreeAfterDays(loc.maxFreeAfterDays, pref?.freeAfterDays ?? 0);
    // Explicit pref wins; otherwise legacy personal-info selection counts as ON.
    const enabled = pref ? pref.enabled !== false : selected.has(loc.id);
    return {
      location: loc,
      enabled,
      priceEur,
      freeAfterDays: freeAfterDays ?? 0,
      travelTimeMinutes: pref?.travelTimeMinutes ?? 0,
      maxDeliveryPriceEur: loc.maxDeliveryPriceEur,
      maxFreeAfterDays: loc.maxFreeAfterDays ?? null,
    };
  });
}

export async function GET() {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    await resetLegacyAutoDeliveryLimits();
    const [scoped, prefs, pricingCurrency, crossBorderEnabled, crossBorderRoutes] = await Promise.all([
      listPartnerCountryDeliveryLocations(partnerId),
      readPartnerDeliveryPrefs(partnerId),
      partnerPricingCurrency(partnerId),
      isPartnerCrossBorderEnabled(partnerId),
      readPartnerCrossBorderRoutes(partnerId),
    ]);
    return NextResponse.json(
      {
        partnerId,
        pricingCurrency,
        countries: scoped.countries,
        items: panelItems(scoped.locations, prefs, scoped.selectedIds),
        options: await deliveryAddOptionsByCountry(scoped.countries),
        crossBorderEnabled,
        crossBorderRoutes,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[partners/delivery-prefs GET]", error);
    return NextResponse.json({ error: "Could not load delivery preferences" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const body = await req.json();
    const raw = Array.isArray(body?.prefs) ? body.prefs : Array.isArray(body) ? body : [];
    const [scoped, previous] = await Promise.all([
      listPartnerCountryDeliveryLocations(partnerId),
      readPartnerDeliveryPrefs(partnerId),
    ]);
    const catalog = scoped.locations;
    const byId = new Map(catalog.map((l) => [l.id, l]));
    const previousById = new Map(previous.map((p) => [p.deliveryLocationId, p]));

    const next: PartnerDeliveryPref[] = [];
    for (const row of raw) {
      const id = String(row?.deliveryLocationId || "").trim();
      const loc = byId.get(id);
      if (!loc) continue;
      const capped = normalizeDeliveryPrice(loc.maxDeliveryPriceEur, Number(row?.priceEur));
      // The form shows prices already lowered to the admin limit. Saving that shown
      // value keeps the partner's own higher price, so raising the limit restores it.
      const stored = previousById.get(id)?.priceEur ?? 0;
      const keepStored =
        hasDeliveryPriceLimit(loc.maxDeliveryPriceEur) &&
        stored > capped.priceEur &&
        capped.priceEur >= loc.maxDeliveryPriceEur;
      const priceEur = keepStored ? stored : capped.priceEur;
      const freeRaw = row?.freeAfterDays;
      const parsedFree =
        freeRaw == null || freeRaw === "" || Number.isNaN(Number(freeRaw))
          ? null
          : Math.max(0, Math.floor(Number(freeRaw)));
      const { freeAfterDays } = capFreeAfterDays(loc.maxFreeAfterDays, parsedFree);
      next.push({
        deliveryLocationId: id,
        enabled: row?.enabled === false ? false : true,
        priceEur,
        freeAfterDays,
        travelTimeMinutes: Math.max(0, Math.floor(Number(row?.travelTimeMinutes) || 0)),
      });
    }

    // Places picked with "+" on the Delivery page: create the catalog row if needed and switch it ON.
    // A place that was added before keeps its saved price and times.
    const countrySet = new Set(scoped.countries.map((c) => c.toUpperCase()));
    const addedIds: string[] = [];
    const addRaw: unknown[] = Array.isArray(body?.add) ? body.add : [];
    const ensured = await Promise.all(
      addRaw.slice(0, 100).map((raw) => ensureDeliveryLocationByCode(String(raw || ""), { isActive: false })),
    );
    for (const loc of ensured) {
      if (!loc || !countrySet.has((loc.countryIso2 || "").toUpperCase())) continue;
      const prior = next.find((p) => p.deliveryLocationId === loc.id) || previousById.get(loc.id);
      const pref: PartnerDeliveryPref = {
        deliveryLocationId: loc.id,
        enabled: true,
        priceEur: normalizeDeliveryPrice(loc.maxDeliveryPriceEur, prior?.priceEur ?? 0).priceEur,
        freeAfterDays: capFreeAfterDays(loc.maxFreeAfterDays, prior?.freeAfterDays ?? 0).freeAfterDays,
        travelTimeMinutes: prior?.travelTimeMinutes ?? 0,
      };
      const index = next.findIndex((p) => p.deliveryLocationId === loc.id);
      if (index >= 0) next[index] = pref;
      else next.push(pref);
      addedIds.push(loc.id);
    }

    // Locations not in this payload keep prior prefs (writePartnerDeliveryPrefs merges).
    const saved = await writePartnerDeliveryPrefs(partnerId, next);

    // Search coverage follows ON locations for this partner's operating countries.
    const submittedById = new Map(next.map((p) => [p.deliveryLocationId, p]));
    const syncedIds = [
      ...new Set([
        ...catalog
          .filter((loc) => {
            const submitted = submittedById.get(loc.id);
            if (submitted) return submitted.enabled !== false;
            const pref = saved.find((p) => p.deliveryLocationId === loc.id);
            return pref ? pref.enabled !== false : false;
          })
          .map((loc) => loc.id),
        ...addedIds,
      ]),
    ];

    // Persist company settings now; publish + listing price sync run after the response
    // so the cabinet UI is not blocked on search-coverage / carDeliveryPrice updates.
    await syncPartnerEnabledDeliveryLocationIds(partnerId, syncedIds, { publish: false });

    let crossBorderEnabled = await isPartnerCrossBorderEnabled(partnerId);
    let crossBorderChanged = false;
    if (typeof body?.crossBorderEnabled === "boolean") {
      crossBorderChanged = body.crossBorderEnabled !== crossBorderEnabled;
      await setPartnerCrossBorderEnabled(partnerId, body.crossBorderEnabled);
      crossBorderEnabled = body.crossBorderEnabled;
    }

    const responseCatalog = addedIds.length
      ? await listPartnerCountryDeliveryLocations(partnerId)
      : { countries: scoped.countries, locations: catalog, selectedIds: syncedIds };

    runAfterResponse(async () => {
      try {
        const { publishPartnerSearchPlaces } = await import("@/lib/server/partner-search-coverage");
        await publishPartnerSearchPlaces(partnerId);
      } catch (error) {
        console.error("[partners/delivery-prefs PUT] publish", error);
      }
      try {
        const partner = await prisma.partner.findUnique({
          where: { id: partnerId },
          select: { id: true, companySettings: true },
        });
        if (partner) {
          const settings = await resolveCompanySettings(partner);
          const { parseBusinessSectors, primaryBusinessSector } = await import("@/lib/partners/business-sectors");
          if (primaryBusinessSector(parseBusinessSectors(settings.businessSectors)) === "tour") {
            const { clearToursPageCache } = await import("@/lib/server/tours-page");
            clearToursPageCache();
          }
        }
      } catch (error) {
        console.error("[partners/delivery-prefs PUT] tours cache", error);
      }
      try {
        await syncPartnerDeliveryPricesToListings(partnerId, saved, responseCatalog.locations);
      } catch (error) {
        console.error("[partners/delivery-prefs PUT] listing sync", error);
      }
      // Push the border-crossing permission onto listings so search filters see it.
      if (crossBorderChanged) {
        try {
          const { listPartnerCarsForExtras } = await import("@/lib/server/partner-extras-fleet");
          const { syncListingExtraPrices } = await import("@/lib/server/sync-listing-extra-prices");
          const { CROSS_BORDER_EXTRA_ID } = await import("@/lib/extras/cross-border");
          const fleet = await listPartnerCarsForExtras(session, partnerId);
          const carIds = fleet.cars.map((car) => car.id);
          if (carIds.length) {
            await syncListingExtraPrices({
              carIds,
              userId: session.user.id,
              email: session.user.email,
              partnerId,
              remoderate: false,
              prices: [
                {
                  extraServiceId: CROSS_BORDER_EXTRA_ID,
                  slug: "cross-border",
                  name: "Border crossing",
                  priceEur: 0,
                  enabled: crossBorderEnabled,
                  forbidden: false,
                },
              ],
            });
          }
        } catch (error) {
          console.error("[partners/delivery-prefs PUT] cross-border listing sync", error);
        }
      }
    });

    return NextResponse.json(
      {
        ok: true,
        prefs: saved,
        countries: responseCatalog.countries,
        items: panelItems(responseCatalog.locations, saved, responseCatalog.selectedIds),
        listingsUpdated: 0,
        crossBorderEnabled,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[partners/delivery-prefs PUT]", error);
    const message =
      error instanceof StoreUnavailableError ? error.message : "Could not save delivery preferences";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
