import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { sessionCookieName } from "@/lib/auth/portals";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { ACTIVE_CABINET_COOKIE } from "@/lib/partners/active-cabinet-cookie";
import {
  CABINET_SWITCH_COOKIE,
  parseCabinetSwitchCookie,
  type CabinetSwitchSeed,
} from "@/lib/partners/cabinet-switch-seed";
import { normalizeCabinetIso2 } from "@/lib/partners/country-cabinet";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import { prisma } from "@/lib/prisma";
import { resolveRootPartner, type SessionPartnerRef } from "@/lib/server/active-partner";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listCountryCabinetsForParent } from "@/lib/server/partner-country-cabinets-store";
import { getTourCabinetForParent } from "@/lib/server/partner-tour-cabinets-store";

export async function readRememberedCabinetSwitch(): Promise<{
  scope: string;
  seed: CabinetSwitchSeed | null;
}> {
  const jar = await cookies();
  const token = jar.get(sessionCookieName("partner"))?.value;
  if (!token) return { scope: "", seed: null };
  const active = jar.get(ACTIVE_CABINET_COOKIE)?.value || "";
  const scope = createHash("sha256").update(`${token}|${active}`).digest("hex").slice(0, 16);
  return { scope, seed: parseCabinetSwitchCookie(jar.get(CABINET_SWITCH_COOKIE)?.value, scope) };
}

export async function rootHomeCountryIso2(rootId: string): Promise<string> {
  try {
    const partner = await prisma.partner.findUnique({
      where: { id: rootId },
      select: {
        id: true,
        operationCountryIso2: true,
        companySettings: true,
        companyName: true,
        email: true,
        phone: true,
      },
    });
    if (!partner) return "";
    const fromOp = normalizeCabinetIso2(partner.operationCountryIso2);
    if (fromOp) return fromOp;
    const { resolveCompanySettings } = await import("@/lib/server/partner-company-settings-store");
    const { resolveOfficeCountryIso2 } = await import("@/lib/catalog/office-locations");
    const settings = await resolveCompanySettings(partner);
    const fromDelivery = normalizeCabinetIso2(settings.deliveryCountryIso2s?.[0]);
    if (fromDelivery) return fromDelivery;
    return normalizeCabinetIso2(resolveOfficeCountryIso2(settings.country));
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[country-cabinets] homeCountryIso2", error);
    }
    return "";
  }
}

export async function loadCabinetSwitchSeed(
  userId: string,
  email: string | null | undefined,
  active: SessionPartnerRef,
): Promise<CabinetSwitchSeed> {
  const rootId = active.rootPartnerId;
  const [rows, tour, root] = await Promise.all([
    listCountryCabinetsForParent(rootId),
    getTourCabinetForParent(rootId),
    active.id === rootId ? Promise.resolve(active) : resolveRootPartner(userId, email),
  ]);
  const countries = rows
    .filter((row) => row.status === "APPROVED" && row.childPartnerId)
    .map((row) => ({
      id: row.id,
      status: row.status,
      countryIso2: row.countryIso2,
      countryName: worldCountryName(row.countryIso2),
      childPartnerId: row.childPartnerId,
    }));
  const homeCountryIso2 = countries.length
    ? normalizeCabinetIso2(root?.operationCountryIso2) || (await rootHomeCountryIso2(rootId))
    : "";
  return {
    parentPartnerId: rootId,
    activePartnerId: active.id,
    homeCountryIso2,
    countries,
    tourLive: tourCabinetIsLive(tour),
    onTourCabinet: Boolean(tour?.childPartnerId && active.id === tour.childPartnerId),
  };
}
