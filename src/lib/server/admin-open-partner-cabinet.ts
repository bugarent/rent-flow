import "server-only";

import { normalizeLogin } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { loadLocalPartner, LOCAL_PARTNER_ID } from "@/lib/auth/local-partner-store";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { primaryBusinessSector, type PartnerBusinessSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";

export type CabinetUser = {
  id: string;
  email: string;
  name: string;
  /** Child cabinet (country fleet or tours) to open under this login. */
  childCabinetId?: string;
  /** Sibling partner row that shares this login but is not the login's own row. */
  siblingPartnerId?: string;
  sector?: PartnerBusinessSector;
};

function toCabinetUser(user: { id: string; email: string; firstName: string; lastName: string }): CabinetUser {
  return { id: user.id, email: user.email, name: `${user.firstName} ${user.lastName}`.trim() };
}

async function vendorByEmail(email: string): Promise<CabinetUser | null> {
  const login = normalizeLogin(email || "");
  if (!login) return null;
  const user = await prisma.user.findFirst({ where: { email: login, role: "VENDOR" } });
  return user ? toCabinetUser(user) : null;
}

function sectorOf(companySettings: unknown): PartnerBusinessSector {
  return primaryBusinessSector(parseCompanySettings(companySettings).businessSectors);
}

/** Login for one partner row, pinned to that exact row when the login belongs to a sibling. */
async function loginForRoot(partner: {
  id: string;
  email: string;
  user: { id: string; email: string; firstName: string; lastName: string; role: string } | null;
}): Promise<CabinetUser | null> {
  if (partner.user?.role === "VENDOR") return toCabinetUser(partner.user);
  const user = await vendorByEmail(partner.email || "");
  if (!user) return null;
  const owner = await prisma.partner.findUnique({ where: { userId: user.id }, select: { id: true } });
  return owner && owner.id !== partner.id ? { ...user, siblingPartnerId: partner.id } : user;
}

/**
 * The login behind a partner's cabinet, for database partners, `file-partner-<userId>` partners,
 * file applications and the local test partner. Null when the partner has no cabinet account yet.
 */
export async function cabinetUserForPartner(partnerId: string): Promise<CabinetUser | null> {
  const id = String(partnerId || "").trim();
  if (!id) return null;

  const local = loadLocalPartner();
  if (id === LOCAL_PARTNER_ID || (local && id === local.id)) {
    return local ? { id: local.id, email: local.email, name: "Test Partner" } : null;
  }

  const partner = await prisma.partner.findUnique({ where: { id }, include: { user: true } });
  if (partner) {
    const sector = sectorOf(partner.companySettings);
    if (partner.parentPartnerId && partnerCanAccessPortal(partner.status)) {
      const parent = await prisma.partner.findUnique({
        where: { id: partner.parentPartnerId },
        include: { user: true },
      });
      const login = parent ? await loginForRoot(parent) : null;
      if (login) return { ...login, childCabinetId: partner.id, sector };
    }
    const login = await loginForRoot(partner);
    return login ? { ...login, sector } : null;
  }

  if (id.startsWith("file-partner-")) {
    const user = await prisma.user.findUnique({ where: { id: id.slice("file-partner-".length) } });
    if (user?.role === "VENDOR") return toCabinetUser(user);
  }

  const { getFilePartnerById } = await import("@/lib/server/partner-applications-store");
  const file = await getFilePartnerById(id);
  return file ? vendorByEmail(file.email) : null;
}
