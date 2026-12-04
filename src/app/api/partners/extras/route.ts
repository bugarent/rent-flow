import { after, NextResponse } from "next/server";
import { z } from "zod";
import { optionalPeriodMoney } from "@/lib/extras/pricing";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { prisma } from "@/lib/prisma";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import {
  createPartnerCustomExtra,
  deactivatePartnerCustomExtra,
  listPartnerCustomExtrasAsPricing,
  partnerCustomToPricing,
} from "@/lib/server/partner-custom-extras-store";
import {
  readPartnerExtraPrefs,
  writePartnerExtraPrefs,
} from "@/lib/server/partner-extras-prefs-store";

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

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(""),
  priceEur: z.number().min(0).optional().default(0),
  maxPriceEur: z.number().min(0).nullable().optional(),
  minPeriodEur: z.number().min(0).nullable().optional(),
  maxPeriodEur: z.number().min(0).nullable().optional(),
  /** After create: offer to customers ("on") or mark forbidden. */
  mode: z.enum(["on", "forbidden"]).optional().default("on"),
  carIds: z.array(z.string().trim().min(1)).optional(),
});

export async function GET() {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const items = await listPartnerCustomExtrasAsPricing(partnerId, { activeOnly: true });
    return NextResponse.json({ partnerId, items });
  } catch (error) {
    console.error("[partners/extras GET]", error);
    return NextResponse.json({ error: "Could not load custom extras" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const body = createSchema.parse(await req.json());
    const row = await createPartnerCustomExtra(partnerId, {
      name: body.name,
      description: body.description,
      priceEur: body.priceEur,
      maxPriceEur: body.maxPriceEur,
    });

    const prefs = await readPartnerExtraPrefs(partnerId);
    const without = prefs.filter((p) => p.extraServiceId !== row.id);
    const forbidden = body.mode === "forbidden";
    const { listPartnerCarsForExtras } = await import("@/lib/server/partner-extras-fleet");
    const fleet = await listPartnerCarsForExtras(session, partnerId);
    const allCarIds = fleet.cars.map((car) => car.id);
    const requestedCarIds = Array.isArray(body.carIds)
      ? body.carIds.map(String).filter(Boolean)
      : [];
    // New custom extra On/Forbidden → every car checked unless the partner sent a subset.
    const carIds = requestedCarIds.length ? requestedCarIds : allCarIds;
    without.push({
      extraServiceId: row.id,
      enabled: true,
      added: true,
      forbidden,
      priceEur: forbidden ? 0 : row.defaultPriceEur,
      minPeriodEur: forbidden ? null : optionalPeriodMoney(body.minPeriodEur),
      maxPeriodEur: forbidden ? null : optionalPeriodMoney(body.maxPeriodEur),
      carIds,
    });
    const savedPrefs = await writePartnerExtraPrefs(partnerId, without);
    after(async () => {
      const { scheduleExtraCopyTranslations } = await import("@/lib/server/extras-store");
      await scheduleExtraCopyTranslations({ force: true });
    });

    try {
      const { syncListingExtraPrices } = await import("@/lib/server/sync-listing-extra-prices");
      const pref = savedPrefs.find((p) => p.extraServiceId === row.id);
      if (pref && fleet.cars.length) {
        await syncListingExtraPrices({
          carIds: fleet.cars.map((car) => car.id),
          userId: session.user.id,
          email: session.user.email,
          partnerId,
          remoderate: false,
          prices: [
            {
              extraServiceId: pref.extraServiceId,
              slug: row.slug,
              name: row.name,
              priceEur: pref.forbidden ? 0 : Number(pref.priceEur) || 0,
              enabled: Boolean(pref.enabled) || Boolean(pref.forbidden),
              forbidden: Boolean(pref.forbidden),
              ...(pref.carIds ? { carIds: pref.carIds } : {}),
            },
          ],
        });
      }
    } catch (syncError) {
      console.warn("[partners/extras POST] listing sync", syncError);
    }

    return NextResponse.json(
      {
        service: partnerCustomToPricing(row),
        mode: body.mode,
        carIds,
      },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? "Invalid extra" }, { status: 400 });
    }
    console.error("[partners/extras POST]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create extra" },
      { status: 500 },
    );
  }
}

/** Partner deletes one of their own services (admin catalog services can only be switched off). */
export async function DELETE(req: Request) {
  try {
    const session = await requirePartnerApi();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const partnerId = await resolvePartnerId(session.user.id, session.user.email);
    const id = new URL(req.url).searchParams.get("id")?.trim() || "";
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const removed = await deactivatePartnerCustomExtra(partnerId, id);
    if (!removed) return NextResponse.json({ error: "Service not found" }, { status: 404 });
    const prefs = await readPartnerExtraPrefs(partnerId);
    if (prefs.some((p) => p.extraServiceId === id)) {
      await writePartnerExtraPrefs(
        partnerId,
        prefs.filter((p) => p.extraServiceId !== id),
      );
    }
    try {
      const { listPartnerCarsForExtras } = await import("@/lib/server/partner-extras-fleet");
      const { syncListingExtraPrices } = await import("@/lib/server/sync-listing-extra-prices");
      const fleet = await listPartnerCarsForExtras(session, partnerId);
      if (fleet.cars.length) {
        await syncListingExtraPrices({
          carIds: fleet.cars.map((car) => car.id),
          userId: session.user.id,
          email: session.user.email,
          partnerId,
          remoderate: false,
          prices: [
            {
              extraServiceId: id,
              priceEur: 0,
              enabled: false,
              forbidden: false,
            },
          ],
        });
      }
    } catch (syncError) {
      console.warn("[partners/extras DELETE] listing sync", syncError);
    }
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    console.error("[partners/extras DELETE]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not delete extra" },
      { status: 500 },
    );
  }
}
