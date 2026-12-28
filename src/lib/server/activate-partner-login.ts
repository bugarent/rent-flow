import { hashSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { nextPartnerSequentialNumber, PORTAL_ID_START } from "@/lib/sequential-ids";
import { findStoredPartnerPassword, getPartnerCredentials } from "@/lib/server/partner-credentials-store";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { partnerHasSector } from "@/lib/partners/business-sectors";
import { parseCompanySettings } from "@/lib/partners/company-settings";

type MessengerName = "WHATSAPP" | "VIBER" | "TELEGRAM";

export type ActivatePartnerLoginResult =
  | { ok: true; partnerId: string; email: string }
  | { ok: false; reason: "no-password" | "email-taken" };

function firstNameOf(contactName: string, representativeFirstName: string | null) {
  return (representativeFirstName || contactName.split(/\s+/)[0] || "Partner").trim() || "Partner";
}

function lastNameOf(contactName: string, representativeLastName: string | null) {
  return (
    representativeLastName ||
    contactName.split(/\s+/).slice(1).join(" ") ||
    "Account"
  ).trim() || "Account";
}

function asMessenger(value: unknown): MessengerName {
  if (value === "VIBER" || value === "TELEGRAM" || value === "WHATSAPP") return value;
  return "WHATSAPP";
}

async function resolveFleetSequentialNumber(
  partner: { sequentialNumber: number | null; companySettings: unknown },
): Promise<number | null> {
  const settings = parseCompanySettings(partner.companySettings);
  const wantsFleet = partnerHasSector(settings.businessSectors, "fleet");
  if (!wantsFleet) return null;
  let sequentialNumber = partner.sequentialNumber;
  if (!sequentialNumber || sequentialNumber < PORTAL_ID_START) {
    sequentialNumber = await nextPartnerSequentialNumber();
  }
  return sequentialNumber;
}

/**
 * When an application stored a password, approval creates the cabinet login
 * (vendor user + APPROVED partner) instead of sending a second registration invite.
 * Multi-sector siblings share one email: the first approved row owns userId;
 * later siblings are approved without stealing that link. Once both the car and
 * the tour half are approved, the car cabinet takes the login and the tour cabinet joins it.
 */
export async function activatePartnerFromStoredPassword(partnerId: string): Promise<ActivatePartnerLoginResult> {
  const result = await openPartnerLogin(partnerId);
  if (result.ok) {
    const approved = await prisma.partner.findUnique({
      where: { id: partnerId },
      select: { id: true, companySettings: true, sequentialNumber: true },
    });
    if (approved) {
      const { settlePartnerSectorCabinets } = await import("@/lib/server/link-multi-sector-cabinets");
      await settlePartnerSectorCabinets(approved);
    }
  }
  return result;
}

async function openPartnerLogin(partnerId: string): Promise<ActivatePartnerLoginResult> {
  const partner = await prisma.partner.findUnique({ where: { id: partnerId } });
  if (!partner) return { ok: false, reason: "no-password" };

  const stored = await getPartnerCredentials(partnerId);
  const password =
    stored?.password?.trim() ||
    (await findStoredPartnerPassword(partnerId, partner.email));
  if (!password) return { ok: false, reason: "no-password" };

  const email = partner.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser && existingUser.role !== "VENDOR") {
    return { ok: false, reason: "email-taken" };
  }

  const sequentialNumber = await resolveFleetSequentialNumber(partner);

  if (existingUser?.role === "VENDOR") {
    const owner = await prisma.partner.findUnique({ where: { userId: existingUser.id } });
    if (owner && owner.id !== partner.id) {
      const sameEmail = owner.email.trim().toLowerCase() === email;
      if (!sameEmail) return { ok: false, reason: "email-taken" };
      await prisma.partner.update({
        where: { id: partner.id },
        data: {
          email,
          status: "APPROVED",
          approvedAt: new Date(),
          sequentialNumber,
          rejectionNote: null,
          inviteToken: null,
          inviteTokenExpiresAt: null,
        },
      });
      return { ok: true, partnerId: partner.id, email };
    }
  }

  const passwordHash = hashSecret(password);
  const user = existingUser
    ? await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          passwordHash,
          role: "VENDOR",
          status: "ACTIVE",
          emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date(),
          firstName: firstNameOf(partner.contactName, partner.representativeFirstName),
          lastName: lastNameOf(partner.contactName, partner.representativeLastName),
          phone: partner.phone,
          countryOfResidence: (partner.phoneCountryIso2 || "GE").toUpperCase(),
          preferredMessenger: asMessenger(partner.messenger),
        },
      })
    : await prisma.user.create({
        data: {
          email,
          passwordHash,
          role: "VENDOR",
          status: "ACTIVE",
          emailVerifiedAt: new Date(),
          firstName: firstNameOf(partner.contactName, partner.representativeFirstName),
          lastName: lastNameOf(partner.contactName, partner.representativeLastName),
          phone: partner.phone,
          countryOfResidence: (partner.phoneCountryIso2 || "GE").toUpperCase(),
          preferredMessenger: asMessenger(partner.messenger),
          messengers: partner.messengers ?? [],
        },
      });

  await prisma.partner.update({
    where: { id: partner.id },
    data: {
      userId: user.id,
      email,
      status: "APPROVED",
      approvedAt: new Date(),
      sequentialNumber,
      rejectionNote: null,
      inviteToken: null,
      inviteTokenExpiresAt: null,
    },
  });

  return { ok: true, partnerId: partner.id, email };
}

/**
 * After approval, the application email and password are the cabinet login.
 * If the user row was never created, or its hash is stale, open it now.
 */
export async function signInApprovedPartnerWithStoredPassword(email: string, password: string) {
  const login = email.trim().toLowerCase();
  const plain = password.trim();
  if (!login || !plain) return null;

  const partners = await prisma.partner.findMany({
    where: { email: { equals: login, mode: "insensitive" } },
  });
  const open = partners.filter((row) => partnerCanAccessPortal(row.status));
  const partner = open.find((row) => row.userId) || open.find((row) => !row.parentPartnerId) || open[0];
  if (!partner) return null;

  const stored = await findStoredPartnerPassword(partner.id, login);
  if (!stored || stored !== plain) return null;

  const activated = await activatePartnerFromStoredPassword(partner.id);
  if (!activated.ok) return null;

  const user = await prisma.user.findUnique({ where: { email: login } });
  if (!user || user.status !== "ACTIVE" || user.role !== "VENDOR") return null;

  return {
    id: user.id,
    email: user.email,
    name: `${user.firstName} ${user.lastName}`.trim(),
    role: user.role,
  };
}
