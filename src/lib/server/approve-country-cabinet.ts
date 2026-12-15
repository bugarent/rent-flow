import "server-only";

import type { Messenger } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  defaultCompanySettings,
  parseCompanySettings,
} from "@/lib/partners/company-settings";
import { emptySeasonalPricing } from "@/lib/partners/seasonal-pricing";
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

/**
 * Fresh country cabinet: keep personal-info fields from the clone application,
 * leave fleet / delivery / extras / seasonal empty for the partner to fill.
 * Shares the parent PRT sequential number.
 */
function cleanCabinetSettings(input: {
  companyName: string;
  email: string;
  snap: {
    firstName: string;
    lastName: string;
    officeCountry: string;
    address: string;
    clientLanguages: string[];
    phone: string;
    secondaryPhone: string;
    messengers: string[];
    secondaryMessengers: string[];
    website: string;
    noWebsite: boolean;
  };
  iso2: string;
}) {
  const { companyName, email, snap, iso2 } = input;
  const messengers = snap.messengers.length ? snap.messengers : ["WHATSAPP"];
  const contactName = `${snap.firstName} ${snap.lastName}`.trim() || companyName;
  const base = defaultCompanySettings({
    companyName,
    email,
    phone: snap.phone,
    secondaryPhone: snap.secondaryPhone || null,
    deliveryCountryIso2s: [iso2],
    primaryMessengers: messengers,
    secondaryMessengers: snap.secondaryMessengers || [],
  });
  return parseCompanySettings(
    {
      ...base,
      title: companyName,
      firstName: snap.firstName,
      lastName: snap.lastName,
      legalName: contactName,
      country: snap.officeCountry || iso2,
      centralOffice: "",
      address: snap.address,
      clientLanguages: snap.clientLanguages.length ? snap.clientLanguages : ["en"],
      logoUrl: "",
      deliveryCountryIso2s: [iso2],
      deliveryLocationIds: [],
      primaryPhone: snap.phone,
      secondaryPhone: snap.secondaryPhone || "",
      primaryMessengers: messengers,
      secondaryMessengers: snap.secondaryMessengers || [],
      website: snap.noWebsite ? "" : snap.website,
      seasonalPricing: emptySeasonalPricing(),
      yearFullySeasonal: true,
      contractUrl: "",
      partnerContractActive: false,
      useSiteContract: true,
      // Fresh partner defaults for pricing sections — filled per country later.
      tariffs: base.tariffs,
      prepMinutes: 90,
      publicHolidays: [],
      offHoursService: false,
      offHoursPrice: "15",
      rentPaymentMethods: ["Cash"],
      requireCreditCard: false,
      depositMethods: ["Cash"],
      cashDepositRefundDays: 0,
      minRentalDays: 1,
    },
    { companyName, email, phone: snap.phone },
  );
}

/** Admin approve: create a clean child Partner fleet for one country (same PRT as parent). */
export async function approveCountryCabinetApplication(applicationId: string) {
  const app = await getCountryCabinetById(applicationId);
  if (!app) throw new Error("not_found");
  if (app.status === "APPROVED" && app.childPartnerId) return app;
  if (app.status === "REJECTED") throw new Error("rejected");

  const snap = app.snapshot;
  const iso2 = app.countryIso2;
  const contactName = `${snap.firstName} ${snap.lastName}`.trim() || app.parentCompanyName;
  const companyName = (app.parentCompanyName.trim() || contactName || "Partner").slice(0, 120);
  const messengers = snap.messengers.length ? snap.messengers : ["WHATSAPP"];
  const idSeed = `${snap.firstName}${snap.lastName}`.replace(/\s+/g, "");
  const personalId = (idSeed.length >= 5 ? idSeed : `${idSeed}00000`).slice(0, 40);

  let settings = cleanCabinetSettings({
    companyName,
    email: app.parentEmail,
    snap,
    iso2,
  });

  let childId = app.childPartnerId;

  try {
    const parent = await prisma.partner.findUnique({
      where: { id: app.parentPartnerId },
      select: { companyName: true, kind: true, companySettings: true, operatingCountryIso2s: true },
    });
    if (!parent) throw new Error("parent_missing");

    // Keep personal-info identity identical to the parent login.
    try {
      const { resolveCompanySettings } = await import("@/lib/server/partner-company-settings-store");
      const { mergeSharedPersonalInfo } = await import("@/lib/partners/shared-personal-info");
      const parentSettings = await resolveCompanySettings({
        id: app.parentPartnerId,
        companySettings: parent.companySettings,
        companyName: parent.companyName,
        email: app.parentEmail,
        phone: snap.phone,
      });
      settings = mergeSharedPersonalInfo(settings, parentSettings);
    } catch {
      /* keep application snapshot */
    }

    const brand = (parent.companyName || companyName).slice(0, 120);

    if (childId) {
      await prisma.partner.update({
        where: { id: childId },
        data: {
          status: "APPROVED",
          parentPartnerId: app.parentPartnerId,
          operationCountryIso2: iso2,
          operatingCountryIso2s: [iso2],
          companySettings: settings,
          companyName: brand,
          contactName,
          // PRT stays on the parent row (unique); UI always shows the parent code.
          sequentialNumber: null,
          approvedAt: new Date(),
        },
      });
    } else {
      const created = await prisma.partner.create({
        data: {
          userId: null,
          parentPartnerId: app.parentPartnerId,
          operationCountryIso2: iso2,
          kind: parent.kind === "PRIVATE" ? "PRIVATE" : "COMPANY",
          companyName: brand,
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
          fleetSize: 0,
          fleetAgeRange: "AGE_0_5",
          status: "APPROVED",
          operatingCountryIso2s: [iso2],
          companySettings: settings,
          sequentialNumber: null,
          approvedAt: new Date(),
        },
      });
      childId = created.id;
    }

    // Keep the parent row's country list in sync so admin shows one account with all countries.
    const { parseIso2List } = await import("@/lib/partner");
    const nextParentCountries = [
      ...new Set([...parseIso2List(parent.operatingCountryIso2s), iso2].filter(Boolean)),
    ];
    await prisma.partner.update({
      where: { id: app.parentPartnerId },
      data: { operatingCountryIso2s: nextParentCountries },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "parent_missing") throw error;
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

/**
 * Partner deletes an added country cabinet (never the main/root login partner).
 * Suspends the child Partner row, drops that ISO2 from the parent country lists,
 * and marks the application rejected so it leaves the switcher and admin row.
 */
export async function removeCountryCabinetByPartner(opts: {
  applicationId: string;
  parentPartnerId: string;
}) {
  const { getCountryCabinetById, removeCountryCabinetApplication } = await import(
    "@/lib/server/partner-country-cabinets-store"
  );
  const { parseIso2List } = await import("@/lib/partner");
  const app = await getCountryCabinetById(opts.applicationId);
  if (!app || app.parentPartnerId !== opts.parentPartnerId) throw new Error("not_found");
  if (app.status !== "APPROVED" && app.status !== "PENDING") throw new Error("not_removable");

  const iso2 = String(app.countryIso2 || "")
    .trim()
    .toUpperCase();
  const childId = app.childPartnerId;
  if (childId) {
    try {
      const child = await prisma.partner.findUnique({
        where: { id: childId },
        select: { id: true, parentPartnerId: true },
      });
      if (child?.parentPartnerId === opts.parentPartnerId) {
        await prisma.partner.update({
          where: { id: childId },
          data: { status: "SUSPENDED" },
        });
      }
    } catch (error) {
      if (isDbOfflineError(error)) throw new Error("db_offline");
      throw error;
    }
  }

  if (iso2) {
    try {
      const parent = await prisma.partner.findUnique({
        where: { id: opts.parentPartnerId },
        select: { operatingCountryIso2s: true, companySettings: true },
      });
      if (parent) {
        const nextCountries = parseIso2List(parent.operatingCountryIso2s).filter((code) => code !== iso2);
        const settings = parseCompanySettings(parent.companySettings);
        const nextSettings = {
          ...settings,
          deliveryCountryIso2s: parseIso2List(settings.deliveryCountryIso2s).filter(
            (code) => code !== iso2,
          ),
        };
        await prisma.partner.update({
          where: { id: opts.parentPartnerId },
          data: {
            operatingCountryIso2s: nextCountries,
            companySettings: nextSettings,
          },
        });
      }
    } catch (error) {
      if (isDbOfflineError(error)) throw new Error("db_offline");
      // Parent country cleanup is best-effort; cabinet removal still proceeds.
      console.warn("[removeCountryCabinetByPartner] parent countries", error);
    }

    try {
      const { readCompanySettingsFile, writeCompanySettingsFile } = await import(
        "@/lib/server/partner-company-settings-store"
      );
      const fileSettings = await readCompanySettingsFile(opts.parentPartnerId);
      if (fileSettings) {
        await writeCompanySettingsFile(opts.parentPartnerId, {
          ...fileSettings,
          deliveryCountryIso2s: parseIso2List(fileSettings.deliveryCountryIso2s).filter(
            (code) => code !== iso2,
          ),
        });
      }
    } catch (error) {
      console.warn("[removeCountryCabinetByPartner] file settings", error);
    }
  }

  const updated = await removeCountryCabinetApplication(opts.applicationId, opts.parentPartnerId);
  if (!updated) throw new Error("update_failed");
  return updated;
}
