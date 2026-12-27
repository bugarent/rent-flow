import "server-only";

import type { Messenger } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  defaultCompanySettings,
  parseCompanySettings,
  TOUR_RENT_PAYMENT_OPTIONS,
} from "@/lib/partners/company-settings";
import { mergeSharedPersonalInfo } from "@/lib/partners/shared-personal-info";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { nextTourSequentialNumber } from "@/lib/sequential-ids";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import {
  getTourCabinetById,
  updateTourCabinetApplication,
} from "@/lib/server/partner-tour-cabinets-store";

function asMessenger(value: string | undefined): Messenger {
  const upper = String(value || "").toUpperCase();
  if (upper === "VIBER" || upper === "TELEGRAM" || upper === "WHATSAPP") return upper;
  return "WHATSAPP";
}

function tourPaymentMethods(methods: string[]): string[] {
  const allowed = new Set<string>(TOUR_RENT_PAYMENT_OPTIONS);
  const kept = methods.filter((method) => allowed.has(method));
  return kept.length ? kept : ["Cash"];
}

/** Admin approve: open a tours cabinet child. The fleet partner row stays fleet-only. */
export async function approveTourCabinetApplication(applicationId: string) {
  const app = await getTourCabinetById(applicationId);
  if (!app) throw new Error("not_found");
  if (app.status === "APPROVED" && app.childPartnerId) {
    if (!app.enabled) {
      const updated = await updateTourCabinetApplication(applicationId, { enabled: true });
      if (!updated) throw new Error("update_failed");
      return updated;
    }
    return app;
  }
  if (app.status === "REJECTED" || app.status === "CANCELLED") throw new Error("rejected");

  let childId = app.childPartnerId;

  try {
    const parent = await prisma.partner.findUnique({
      where: { id: app.parentPartnerId },
      select: {
        kind: true,
        companyName: true,
        companySettings: true,
        email: true,
        phone: true,
        phoneCountryIso2: true,
        secondaryPhone: true,
        secondaryPhoneCountryIso2: true,
        operatingCountryIso2s: true,
        personalId: true,
      },
    });
    if (!parent) throw new Error("parent_missing");

    const parentSettings = await resolveCompanySettings({
      id: app.parentPartnerId,
      companySettings: parent.companySettings,
      companyName: parent.companyName,
      email: parent.email,
      phone: parent.phone,
    });
    if (primaryBusinessSector(parentSettings.businessSectors) === "tour") {
      throw new Error("already_tour");
    }

    const tourSequentialNumber =
      parentSettings.tourSequentialNumber || (await nextTourSequentialNumber());
    const brand = (parent.companyName || app.parentCompanyName || "Partner").slice(0, 120);
    const contactName =
      `${parentSettings.firstName} ${parentSettings.lastName}`.trim() || parent.companyName;
    const messengers = parentSettings.primaryMessengers.length
      ? parentSettings.primaryMessengers
      : ["WHATSAPP"];

    const base = defaultCompanySettings({
      companyName: brand,
      email: parent.email,
      phone: parentSettings.primaryPhone || parent.phone,
      secondaryPhone: parentSettings.secondaryPhone || parent.secondaryPhone,
      deliveryCountryIso2s: parentSettings.deliveryCountryIso2s,
      primaryMessengers: messengers,
      secondaryMessengers: parentSettings.secondaryMessengers,
    });
    const settings = parseCompanySettings(
      {
        ...mergeSharedPersonalInfo(base, parentSettings),
        businessSectors: ["tour"],
        tourSequentialNumber,
        country: parentSettings.country,
        deliveryCountryIso2s: parentSettings.deliveryCountryIso2s,
        deliveryLocationIds: [],
        rentPaymentMethods: tourPaymentMethods(parentSettings.rentPaymentMethods),
        logoUrl: parentSettings.logoUrl,
      },
      { companyName: brand, email: parent.email, phone: parent.phone },
    );

    if (childId) {
      await prisma.partner.update({
        where: { id: childId },
        data: {
          status: "APPROVED",
          parentPartnerId: app.parentPartnerId,
          companySettings: settings,
          companyName: brand,
          contactName,
          sequentialNumber: null,
          approvedAt: new Date(),
        },
      });
    } else {
      const created = await prisma.partner.create({
        data: {
          userId: null,
          parentPartnerId: app.parentPartnerId,
          kind: parent.kind === "PRIVATE" ? "PRIVATE" : "COMPANY",
          companyName: brand,
          contactName,
          personalId: parent.personalId || "",
          representativeFirstName: parentSettings.firstName || null,
          representativeLastName: parentSettings.lastName || null,
          email: parent.email,
          phone: parentSettings.primaryPhone || parent.phone,
          phoneCountryIso2: parent.phoneCountryIso2 || "GE",
          secondaryPhone: parentSettings.secondaryPhone || parent.secondaryPhone,
          secondaryPhoneCountryIso2: parent.secondaryPhoneCountryIso2,
          messenger: asMessenger(messengers[0]),
          messengers,
          fleetSize: 0,
          fleetAgeRange: "AGE_0_5",
          status: "APPROVED",
          operatingCountryIso2s: parent.operatingCountryIso2s ?? parentSettings.deliveryCountryIso2s,
          companySettings: settings,
          sequentialNumber: null,
          approvedAt: new Date(),
        },
      });
      childId = created.id;
    }
  } catch (error) {
    if (error instanceof Error && (error.message === "parent_missing" || error.message === "already_tour")) {
      throw error;
    }
    if (isDbOfflineError(error)) throw new Error("db_offline");
    throw error;
  }

  const updated = await updateTourCabinetApplication(applicationId, {
    status: "APPROVED",
    enabled: true,
    childPartnerId: childId,
    rejectionNote: null,
    unreadForAdmin: 0,
  });
  if (!updated) throw new Error("update_failed");
  return updated;
}

export async function rejectTourCabinetApplication(applicationId: string, note: string) {
  const app = await getTourCabinetById(applicationId);
  if (!app) throw new Error("not_found");
  if (app.status === "APPROVED") throw new Error("already_approved");

  const updated = await updateTourCabinetApplication(applicationId, {
    status: "REJECTED",
    enabled: false,
    rejectionNote: note.trim() || null,
    unreadForAdmin: 0,
  });
  if (!updated) throw new Error("update_failed");
  return updated;
}
