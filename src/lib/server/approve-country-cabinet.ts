import "server-only";

import type { Messenger } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { defaultCompanySettings, parseCompanySettings } from "@/lib/partners/company-settings";
import { nextPartnerSequentialNumber } from "@/lib/sequential-ids";
import {
  getCountryCabinetById,
  updateCountryCabinetApplication,
} from "@/lib/server/partner-country-cabinets-store";
import { isDbOfflineError } from "@/lib/server/db-errors";

function asMessenger(value: string | undefined): Messenger {
  const upper = String(value || "").toUpperCase();
  if (upper === "VIBER" || upper === "TELEGRAM" || upper === "WHATSAPP") return upper;
  return "WHATSAPP";
}

function brandName(firstName: string, lastName: string, parentCompany: string, iso2: string) {
  const person = `${firstName} ${lastName}`.trim();
  const base = parentCompany.trim() || person || "Partner";
  return `${base} (${iso2})`.slice(0, 120);
}

/** Admin approve: create a child Partner fleet for one country and link the application. */
export async function approveCountryCabinetApplication(applicationId: string) {
  const app = await getCountryCabinetById(applicationId);
  if (!app) throw new Error("not_found");
  if (app.status === "APPROVED" && app.childPartnerId) return app;
  if (app.status === "REJECTED") throw new Error("rejected");

  const snap = app.snapshot;
  const iso2 = app.countryIso2;
  const contactName = `${snap.firstName} ${snap.lastName}`.trim() || app.parentCompanyName;
  const companyName = brandName(snap.firstName, snap.lastName, app.parentCompanyName, iso2);
  const messengers = snap.messengers.length ? snap.messengers : ["WHATSAPP"];
  const idSeed = `${snap.firstName}${snap.lastName}`.replace(/\s+/g, "");
  const personalId = (idSeed.length >= 5 ? idSeed : `${idSeed}00000`).slice(0, 40);

  const baseSettings = defaultCompanySettings({
    companyName,
    email: app.parentEmail,
    phone: snap.phone,
    deliveryCountryIso2s: [iso2],
    primaryMessengers: messengers,
    secondaryMessengers: snap.secondaryMessengers || [],
  });
  const settings = parseCompanySettings(
    {
      ...baseSettings,
      title: companyName,
      firstName: snap.firstName,
      lastName: snap.lastName,
      legalName: contactName,
      country: snap.officeCountry || iso2,
      address: snap.address,
      clientLanguages: snap.clientLanguages,
      deliveryCountryIso2s: [iso2],
      deliveryLocationIds: [],
      primaryPhone: snap.phone,
      secondaryPhone: snap.secondaryPhone || "",
      primaryMessengers: messengers,
      secondaryMessengers: snap.secondaryMessengers || [],
      website: snap.noWebsite ? "" : snap.website,
    },
    { companyName, email: app.parentEmail, phone: snap.phone },
  );

  let childId = app.childPartnerId;

  try {
    if (childId) {
      await prisma.partner.update({
        where: { id: childId },
        data: {
          status: "APPROVED",
          parentPartnerId: app.parentPartnerId,
          operationCountryIso2: iso2,
          operatingCountryIso2s: [iso2],
          companySettings: settings,
          companyName,
          contactName,
          approvedAt: new Date(),
        },
      });
    } else {
      const sequentialNumber = await nextPartnerSequentialNumber();
      const created = await prisma.partner.create({
        data: {
          userId: null,
          parentPartnerId: app.parentPartnerId,
          operationCountryIso2: iso2,
          kind: "COMPANY",
          companyName,
          contactName,
          personalId,
          representativeFirstName: snap.firstName,
          representativeLastName: snap.lastName,
          email: app.parentEmail,
          phone: snap.phone,
          phoneCountryIso2: snap.phoneCountryIso2 || iso2,
          secondaryPhone: snap.secondaryPhone || null,
          secondaryPhoneCountryIso2: snap.secondaryPhoneCountryIso2 || null,
          messenger: asMessenger(messengers[0]),
          messengers,
          fleetSize: 1,
          fleetAgeRange: "AGE_0_5",
          status: "APPROVED",
          operatingCountryIso2s: [iso2],
          companySettings: settings,
          sequentialNumber,
          approvedAt: new Date(),
        },
      });
      childId = created.id;
    }
  } catch (error) {
    if (isDbOfflineError(error)) throw new Error("db_offline");
    throw error;
  }

  const updated = await updateCountryCabinetApplication(applicationId, {
    status: "APPROVED",
    childPartnerId: childId,
    rejectionNote: null,
    unreadForAdmin: 0,
  });
  if (!updated) throw new Error("update_failed");
  return updated;
}

export async function rejectCountryCabinetApplication(applicationId: string, note: string) {
  const app = await getCountryCabinetById(applicationId);
  if (!app) throw new Error("not_found");
  if (app.status === "APPROVED") throw new Error("already_approved");

  const updated = await updateCountryCabinetApplication(applicationId, {
    status: "REJECTED",
    rejectionNote: note.trim() || null,
    unreadForAdmin: 0,
  });
  if (!updated) throw new Error("update_failed");
  return updated;
}
