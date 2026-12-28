import "server-only";

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { ACTIVE_CABINET_COOKIE } from "@/lib/partners/active-cabinet-cookie";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { loadPartnerIdentityByUserId } from "@/lib/server/partner-identity-cache";

export type SessionPartnerRef = {
  id: string;
  email: string;
  companyName: string;
  status: string;
  parentPartnerId: string | null;
  operationCountryIso2: string | null;
  isCountryCabinet: boolean;
  rootPartnerId: string;
};

async function loadRootPartner(userId: string, email?: string | null) {
  try {
    const partner = await loadPartnerIdentityByUserId(userId);
    if (partner) {
      const { adminPinnedPartnerId } = await import("@/lib/server/admin-cabinet-pin");
      const pinnedId = await adminPinnedPartnerId(userId);
      if (pinnedId && pinnedId !== partner.id) {
        const pinned = await prisma.partner.findUnique({
          where: { id: pinnedId },
          select: {
            id: true,
            email: true,
            companyName: true,
            status: true,
            parentPartnerId: true,
            operationCountryIso2: true,
            userId: true,
          },
        });
        if (pinned && !pinned.userId && !pinned.parentPartnerId && partnerCanAccessPortal(pinned.status)) {
          return pinned;
        }
      }
      return partner;
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const local = loadLocalPartner();
  if (userId === LOCAL_PARTNER_ID || local?.id === userId || (email && local?.email === email)) {
    return {
      id: LOCAL_PARTNER_ID,
      email: email || local?.email || "",
      companyName: local?.companyName || "Partner",
      status: "APPROVED",
      parentPartnerId: null as string | null,
      operationCountryIso2: null as string | null,
    };
  }
  return null;
}

/** Root (login) partner for the session — never a country clone. */
export async function resolveRootPartner(
  userId: string,
  email?: string | null,
): Promise<SessionPartnerRef | null> {
  const root = await loadRootPartner(userId, email);
  if (!root) return null;
  return {
    id: root.id,
    email: root.email,
    companyName: root.companyName,
    status: root.status,
    parentPartnerId: null,
    operationCountryIso2: root.operationCountryIso2 ?? null,
    isCountryCabinet: false,
    rootPartnerId: root.id,
  };
}

/**
 * Partner id used for cars / delivery / extras: cookie cabinet when it belongs to this login,
 * otherwise the root partner.
 */
export async function resolveActivePartner(
  userId: string,
  email?: string | null,
): Promise<SessionPartnerRef | null> {
  const root = await resolveRootPartner(userId, email);
  if (!root) return null;

  let activeId = "";
  try {
    const jar = await cookies();
    activeId = (jar.get(ACTIVE_CABINET_COOKIE)?.value || "").trim();
  } catch {
    activeId = "";
  }

  if (!activeId || activeId === root.id) return root;

  try {
    const child = await prisma.partner.findUnique({
      where: { id: activeId },
      select: {
        id: true,
        email: true,
        companyName: true,
        status: true,
        parentPartnerId: true,
        operationCountryIso2: true,
      },
    });
    if (child && child.parentPartnerId === root.id && partnerCanAccessPortal(child.status)) {
      try {
        const { getTourCabinetByChildId } = await import("@/lib/server/partner-tour-cabinets-store");
        const { tourCabinetIsLive } = await import("@/lib/partners/tour-cabinet");
        const tour = await getTourCabinetByChildId(child.id);
        if (tour && !tourCabinetIsLive(tour)) return root;
      } catch {
        /* country cabinets have no tour-offer row */
      }
      return {
        id: child.id,
        email: child.email,
        companyName: child.companyName,
        status: child.status,
        parentPartnerId: child.parentPartnerId,
        operationCountryIso2: child.operationCountryIso2,
        isCountryCabinet: true,
        rootPartnerId: root.id,
      };
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  return root;
}

/**
 * True when the session may manage this partner row: the login partner itself,
 * or a country-cabinet child of that login.
 */
export async function sessionOwnsPartnerId(
  partnerId: string,
  userId: string,
  email?: string | null,
): Promise<boolean> {
  const id = String(partnerId || "").trim();
  if (!id) return false;
  const root = await resolveRootPartner(userId, email);
  if (!root) return false;
  if (root.id === id) return true;
  try {
    const child = await prisma.partner.findUnique({
      where: { id },
      select: { parentPartnerId: true },
    });
    return Boolean(child && child.parentPartnerId === root.id);
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }
  return false;
}
