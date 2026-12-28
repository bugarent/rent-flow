import type { Messenger } from "@prisma/client";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { FLEET_AGE_RANGES, PARTNER_SOCIAL_PLATFORMS } from "@/lib/partner";
import { formatInternationalPhone } from "@/lib/catalog/dial-codes";
import {
  applicationCompanySettings,
  normalizeRequestedLocationCodes,
  saveApplicationPlaces,
} from "@/lib/server/partner-search-coverage";
import { parseCompanySettings, type PartnerCompanySettings } from "@/lib/partners/company-settings";
import {
  PARTNER_BUSINESS_SECTORS,
  parseBusinessSectors,
  partnerHasSector,
  primaryBusinessSector,
  type PartnerBusinessSector,
} from "@/lib/partners/business-sectors";
import { assertAllowedOperatingCountries } from "@/lib/server/partner-operating-countries";
import { isDbOfflineError } from "@/lib/server/db-errors";
import {
  buildPartnerApplicationMessage,
  parsePartnerApplicationMessages,
  partnerReapplyWindowStart,
  type PartnerApplicationMessageSnapshot,
} from "@/lib/partner-application-messages";
import { PORTAL_ID_START } from "@/lib/ids";
import {
  allocatePartnerSectorNumbers,
  nextPartnerSequentialNumber,
} from "@/lib/sequential-ids";

const businessSectorValues = [...PARTNER_BUSINESS_SECTORS] as [string, ...string[]];

function asMessenger(value: string | undefined): Messenger {
  if (value === "VIBER" || value === "TELEGRAM") return value;
  return "WHATSAPP";
}

const fleetAgeValues = FLEET_AGE_RANGES.map((r) => r.value) as [string, ...string[]];
const socialValues = PARTNER_SOCIAL_PLATFORMS.map((p) => p.value) as [string, ...string[]];

const applicationSchema = z
  .object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
    // The form no longer asks company vs private; older clients may still send it.
    kind: z.enum(["COMPANY", "PRIVATE"]).optional().default("COMPANY"),
    identificationNumber: z.string().trim().min(5).max(40),
    email: z.string().email(),
    contactEmail: z.string().email().optional(),
    phone: z.string().trim().min(8).max(40),
    phoneCountryIso2: z.string().length(2),
    secondaryPhone: z.string().trim().min(8).max(40).optional(),
    secondaryPhoneCountryIso2: z.string().length(2).optional(),
    messengers: z.array(z.enum(socialValues)).min(1),
    fleetSize: z.number().int().min(1).max(10000),
    fleetAgeRange: z.enum(fleetAgeValues),
    countryIso2s: z.array(z.string().length(2)).min(1),
    // Applications pick countries only; places are added later on the Delivery page.
    locationCodes: z.array(z.string().trim().min(2).max(80)).max(400).default([]),
    title: z.string().trim().max(120).optional(),
    officeCountry: z.string().trim().max(80).optional(),
    centralOffice: z.string().trim().max(80).optional(),
    address: z.string().trim().max(240).optional(),
    clientLanguages: z.array(z.string().trim().min(2).max(8)).max(20).optional(),
    logoUrl: z.string().trim().max(300).optional(),
    website: z.string().trim().max(200).optional(),
    secondaryMessengers: z.array(z.enum(socialValues)).optional(),
    businessSectors: z.array(z.enum(businessSectorValues)).min(1).max(3),
    password: z.string().min(6).max(128),
    confirmPassword: z.string().min(6).max(128),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

async function registerApplicationLocations(codes: string[]) {
  try {
    const { registerApplicationDeliveryLocations } = await import("@/lib/server/partner-search-coverage");
    await registerApplicationDeliveryLocations(codes);
  } catch (error) {
    console.warn("[partners] could not add application delivery locations:", error);
  }
}

async function rememberPartnerPassword(partnerId: string, email: string, password: string) {
  try {
    const { setPartnerCredentials } = await import("@/lib/server/partner-credentials-store");
    await setPartnerCredentials(partnerId, email, password);
  } catch (error) {
    console.warn("[partners] could not store cabinet password:", error);
  }
}

function buildSectorSettings(input: {
  brandName: string;
  body: z.infer<typeof applicationSchema>;
  email: string;
  phone: string;
  secondaryPhone: string;
  messengers: string[];
  countryIso2s: string[];
  locationCodes: string[];
  sector: PartnerBusinessSector;
  multiSectorGroupId: string | null;
  tourSequentialNumber: number | null;
}): PartnerCompanySettings {
  return {
    ...applicationCompanySettings({
      companyName: input.brandName,
      firstName: input.body.firstName.trim(),
      lastName: input.body.lastName.trim(),
      email: input.body.contactEmail?.trim() || input.email,
      phone: input.phone,
      secondaryPhone: input.secondaryPhone || "",
      messengers: input.messengers,
      secondaryMessengers: input.body.secondaryMessengers || [],
      countryIso2s: input.countryIso2s,
      locationCodes: input.locationCodes,
      officeCountry: input.body.officeCountry || "",
      centralOffice: input.body.centralOffice || "",
      address: input.body.address || "",
      clientLanguages: input.body.clientLanguages || [],
      logoUrl: input.body.logoUrl || "",
      website: input.body.website || "",
      businessSectors: [input.sector],
    }),
    multiSectorGroupId: input.multiSectorGroupId,
    tourSequentialNumber: input.tourSequentialNumber,
  };
}

async function saveViaFile(input: {
  snapshot: PartnerApplicationMessageSnapshot;
  contactName: string;
  secondaryPhone: string | null;
  secondaryPhoneCountryIso2: string | null;
  password: string;
  brandName: string;
  body: z.infer<typeof applicationSchema>;
  email: string;
  phone: string;
  messengers: string[];
  countryIso2s: string[];
  locationCodes: string[];
  businessSectors: PartnerBusinessSector[];
  multiSectorGroupId: string | null;
}) {
  try {
    const { createOrReapplyFilePartnersBySector } = await import(
      "@/lib/server/partner-applications-store"
    );
    const { partners, reapplied } = await createOrReapplyFilePartnersBySector({
      snapshot: input.snapshot,
      contactName: input.contactName,
      secondaryPhone: input.secondaryPhone,
      secondaryPhoneCountryIso2: input.secondaryPhoneCountryIso2,
      password: input.password,
      businessSectors: input.businessSectors,
      multiSectorGroupId: input.multiSectorGroupId,
      buildSettings: async (sector) => {
        const numbers = await allocatePartnerSectorNumbers([sector]);
        return buildSectorSettings({
          brandName: input.brandName,
          body: input.body,
          email: input.email,
          phone: input.phone,
          secondaryPhone: input.secondaryPhone || "",
          messengers: input.messengers,
          countryIso2s: input.countryIso2s,
          locationCodes: input.locationCodes,
          sector,
          multiSectorGroupId: input.multiSectorGroupId,
          tourSequentialNumber: numbers.tourSequentialNumber,
        });
      },
    });

    for (const partner of partners) {
      try {
        const settings = partner.companySettings as PartnerCompanySettings | undefined;
        if (settings) {
          await saveApplicationPlaces(partner.id, settings);
          await registerApplicationLocations(settings.deliveryLocationIds || []);
        }
      } catch {
        /* the application itself is already stored */
      }
      try {
        const { setPartnerCredentials } = await import("@/lib/server/partner-credentials-store");
        await setPartnerCredentials(partner.id, input.snapshot.email, input.password);
      } catch {
        /* cabinet password is applied again when an admin approves */
      }
    }

    const { invalidateAdminModerationUnread } = await import(
      "@/lib/server/admin-moderation-unread"
    );
    invalidateAdminModerationUnread();
    const primary = partners[0];
    return NextResponse.json(
      {
        partnerId: primary?.id,
        partnerIds: partners.map((p) => p.id),
        sectors: input.businessSectors,
        status: primary?.status || "PENDING",
        reapplied,
        unreadReapplyCount: partners.reduce((n, p) => n + (p.unreadReapplyCount || 0), 0),
        countries: input.snapshot.countryIso2s,
        storedLocally: true,
        message: reapplied
          ? "Your previous application was updated. An administrator will review the new request shortly."
          : input.businessSectors.length > 1
            ? "Applications received. Each selected sector will be reviewed separately."
            : "Application received. An administrator will review it shortly.",
      },
      { status: reapplied ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof Error && error.message === "IN_PROGRESS") {
      return NextResponse.json(
        { error: "An application with this email is already in progress.", code: "EMAIL_EXISTS" },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message === "EMAIL_EXISTS") {
      return NextResponse.json(
        { error: "An application with this email is already registered.", code: "EMAIL_EXISTS" },
        { status: 409 },
      );
    }
    if (error instanceof Error && error.message === "PHONE_EXISTS") {
      return NextResponse.json(
        { error: "A partner with this phone number is already registered.", code: "PHONE_EXISTS" },
        { status: 409 },
      );
    }
    throw error;
  }
}

type ReopenRow = {
  id: string;
  status: string;
  sequentialNumber: number | null;
  contactName: string;
  email: string;
  phone: string;
  phoneCountryIso2: string | null;
  messengers: unknown;
  fleetSize: number;
  fleetAgeRange: string;
  kind: string;
  personalId: string | null;
  representativeFirstName: string | null;
  representativeLastName: string | null;
  operatingCountryIso2s: unknown;
  companySettings: unknown;
  applicationMessages?: unknown;
};

function sectorOfRow(row: ReopenRow): PartnerBusinessSector {
  return primaryBusinessSector(
    (row.companySettings as { businessSectors?: unknown } | null)?.businessSectors,
  );
}

function sectorsOfRow(row: ReopenRow): PartnerBusinessSector[] {
  return parseBusinessSectors(
    (row.companySettings as { businessSectors?: unknown } | null)?.businessSectors,
  );
}

/** Public partner application. The email and password become the cabinet login after approval. */
export async function POST(req: Request) {
  try {
    const body = applicationSchema.parse(await req.json());
    const email = body.email.toLowerCase().trim();
    const countryIso2s = [...new Set(body.countryIso2s.map((c) => c.toUpperCase()))];
    const locationCodes = normalizeRequestedLocationCodes(countryIso2s, body.locationCodes);
    const messengers = [...new Set(body.messengers)];
    const phone = formatInternationalPhone(body.phoneCountryIso2, body.phone);
    const secondaryPhone = body.secondaryPhone
      ? formatInternationalPhone(body.secondaryPhoneCountryIso2 || body.phoneCountryIso2, body.secondaryPhone)
      : "";
    if (!phone) {
      return NextResponse.json({ error: "A phone number with country code is required" }, { status: 400 });
    }

    try {
      const { isPartnerContactBanned, formatPartnerBanWarning } = await import(
        "@/lib/server/partner-bans-store"
      );
      const ban = await isPartnerContactBanned({ email, phone });
      if (ban) {
        return NextResponse.json(
          {
            error: formatPartnerBanWarning(ban, "en"),
            banned: true,
            ban,
          },
          { status: 403 },
        );
      }
    } catch {
      /* optional */
    }

    const countryError = await assertAllowedOperatingCountries(countryIso2s);
    if (countryError) {
      return NextResponse.json({ error: countryError }, { status: 400 });
    }
    const contactName = `${body.firstName.trim()} ${body.lastName.trim()}`.trim();
    const picked = parseBusinessSectors(body.businessSectors);
    const businessSectors = PARTNER_BUSINESS_SECTORS.filter((sector) => picked.includes(sector));
    if (!businessSectors.length) {
      return NextResponse.json(
        { error: "Select at least one business sector (fleet or tour)." },
        { status: 400 },
      );
    }
    const snapshot: PartnerApplicationMessageSnapshot = {
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      kind: body.kind,
      identificationNumber: body.identificationNumber.trim(),
      email,
      phone,
      phoneCountryIso2: body.phoneCountryIso2.toUpperCase(),
      messengers,
      fleetSize: body.fleetSize,
      fleetAgeRange: body.fleetAgeRange,
      countryIso2s,
      locationCodes,
      businessSectors,
    };
    const brandName = body.title?.trim() || contactName;
    const multiSectorGroupId = businessSectors.length > 1 ? randomUUID() : null;

    const filePayload = {
      snapshot,
      contactName,
      secondaryPhone: secondaryPhone || null,
      secondaryPhoneCountryIso2: body.secondaryPhoneCountryIso2?.toUpperCase() || null,
      password: body.password,
      brandName,
      body,
      email,
      phone,
      messengers,
      countryIso2s,
      locationCodes,
      businessSectors,
      multiSectorGroupId,
    };

    try {
      const windowStart = partnerReapplyWindowStart();
      const reopenCandidates = (await prisma.partner.findMany({
        where: {
          status: { in: ["PENDING", "REJECTED"] },
          updatedAt: { gte: windowStart },
          OR: [
            { email },
            { phone },
            ...(secondaryPhone
              ? [{ phone: secondaryPhone }, { secondaryPhone }, { secondaryPhone: phone }]
              : []),
          ],
        },
        orderBy: { updatedAt: "desc" },
      })) as ReopenRow[];

      const { findPartnerContactConflict } = await import(
        "@/lib/server/assert-partner-contact-unique"
      );
      const conflict = await findPartnerContactConflict({
        email,
        phone,
        secondaryPhone,
        excludePartnerIds: reopenCandidates.map((c) => c.id),
      });
      if (conflict) {
        return NextResponse.json(
          { error: conflict.error, code: conflict.code },
          { status: 409 },
        );
      }

      const usedIds = new Set<string>();
      const createdIds: string[] = [];
      let anyReapplied = false;
      let maxUnread = 0;

      for (const sector of businessSectors) {
        const exact = reopenCandidates.find((c) => {
          if (usedIds.has(c.id)) return false;
          const secs = sectorsOfRow(c);
          return secs.length <= 1 && sectorOfRow(c) === sector;
        });
        const legacyMulti = reopenCandidates.find((c) => {
          if (usedIds.has(c.id) || exact) return false;
          const secs = sectorsOfRow(c);
          return secs.length > 1 && secs.includes(sector);
        });
        const reopenCandidate = exact || legacyMulti;
        const keptTour =
          sector === "tour" && reopenCandidate
            ? parseCompanySettings(reopenCandidate.companySettings).tourSequentialNumber
            : null;
        const numbers = keptTour
          ? { sequentialNumber: null, tourSequentialNumber: keptTour }
          : await allocatePartnerSectorNumbers([sector]);
        const placeSettings = buildSectorSettings({
          brandName,
          body,
          email,
          phone,
          secondaryPhone: secondaryPhone || "",
          messengers,
          countryIso2s,
          locationCodes,
          sector,
          multiSectorGroupId,
          tourSequentialNumber: numbers.tourSequentialNumber,
        });
        const sectorSnapshot: PartnerApplicationMessageSnapshot = {
          ...snapshot,
          businessSectors: [sector],
        };

        if (reopenCandidate) {
          usedIds.add(reopenCandidate.id);
          anyReapplied = true;
          const messages = parsePartnerApplicationMessages(
            (reopenCandidate as { applicationMessages?: unknown }).applicationMessages,
          );
          if (!messages.some((m) => m.kind === "INITIAL")) {
            messages.unshift(
              buildPartnerApplicationMessage(
                "INITIAL",
                {
                  firstName:
                    reopenCandidate.representativeFirstName ||
                    reopenCandidate.contactName.split(/\s+/)[0] ||
                    "",
                  lastName:
                    reopenCandidate.representativeLastName ||
                    reopenCandidate.contactName.split(/\s+/).slice(1).join(" ") ||
                    "",
                  kind: reopenCandidate.kind === "PRIVATE" ? "PRIVATE" : "COMPANY",
                  identificationNumber: reopenCandidate.personalId || "",
                  email: reopenCandidate.email,
                  phone: reopenCandidate.phone,
                  phoneCountryIso2: reopenCandidate.phoneCountryIso2 || "GE",
                  messengers: Array.isArray(reopenCandidate.messengers)
                    ? (reopenCandidate.messengers as string[])
                    : [],
                  fleetSize: reopenCandidate.fleetSize,
                  fleetAgeRange: reopenCandidate.fleetAgeRange,
                  countryIso2s: Array.isArray(reopenCandidate.operatingCountryIso2s)
                    ? (reopenCandidate.operatingCountryIso2s as string[])
                    : [],
                  locationCodes: [],
                  businessSectors: sectorsOfRow(reopenCandidate),
                },
                true,
              ),
            );
          }
          messages.push(buildPartnerApplicationMessage("REAPPLY", sectorSnapshot, false));
          const unreadReapplyCount = messages.filter(
            (m) => m.kind === "REAPPLY" && !m.readByAdmin,
          ).length;
          maxUnread = Math.max(maxUnread, unreadReapplyCount);

          let sequentialNumber = reopenCandidate.sequentialNumber;
          const wantsFleet = partnerHasSector([sector], "fleet");
          if (wantsFleet && (sequentialNumber == null || sequentialNumber < PORTAL_ID_START)) {
            sequentialNumber = numbers.sequentialNumber ?? (await nextPartnerSequentialNumber());
          }
          if (!wantsFleet) sequentialNumber = null;

          const updated = await prisma.partner.update({
            where: { id: reopenCandidate.id },
            data: {
              kind: body.kind,
              contactName,
              companyName: brandName,
              personalId: body.identificationNumber.trim(),
              email,
              phone,
              phoneCountryIso2: body.phoneCountryIso2.toUpperCase(),
              secondaryPhone: secondaryPhone || null,
              secondaryPhoneCountryIso2: body.secondaryPhoneCountryIso2?.toUpperCase() || null,
              messenger: asMessenger(messengers[0]),
              messengers,
              fleetSize: body.fleetSize,
              fleetAgeRange: body.fleetAgeRange as "AGE_0_5" | "AGE_6_9" | "AGE_10_PLUS",
              representativeFirstName: body.firstName.trim(),
              representativeLastName: body.lastName.trim(),
              operatingCountryIso2s: countryIso2s,
              companySettings: placeSettings,
              applicationMessages: messages,
              unreadReapplyCount,
              sequentialNumber,
              ...(sectorOfRow(reopenCandidate) === "tour" ? { parentPartnerId: null } : {}),
              status: "PENDING",
            },
          });

          await saveApplicationPlaces(updated.id, placeSettings);
          await rememberPartnerPassword(updated.id, email, body.password);
          createdIds.push(updated.id);
          continue;
        }

        const initialMessage = buildPartnerApplicationMessage("INITIAL", sectorSnapshot, true);
        const partner = await prisma.partner.create({
          data: {
            kind: body.kind,
            contactName,
            companyName: brandName,
            personalId: body.identificationNumber,
            email,
            phone,
            phoneCountryIso2: body.phoneCountryIso2.toUpperCase(),
            secondaryPhone: secondaryPhone || null,
            secondaryPhoneCountryIso2: body.secondaryPhoneCountryIso2?.toUpperCase() || null,
            messenger: asMessenger(messengers[0]),
            messengers,
            fleetSize: body.fleetSize,
            fleetAgeRange: body.fleetAgeRange as "AGE_0_5" | "AGE_6_9" | "AGE_10_PLUS",
            status: "PENDING",
            representativeFirstName: body.firstName.trim(),
            representativeLastName: body.lastName.trim(),
            operatingCountryIso2s: countryIso2s,
            companySettings: placeSettings,
            applicationMessages: [initialMessage],
            unreadReapplyCount: 0,
            sequentialNumber: numbers.sequentialNumber,
          },
        });

        await saveApplicationPlaces(partner.id, placeSettings);
        await rememberPartnerPassword(partner.id, email, body.password);
        createdIds.push(partner.id);
      }

      await registerApplicationLocations(locationCodes);

      for (const leftover of reopenCandidates) {
        if (usedIds.has(leftover.id)) continue;
        if (leftover.status !== "PENDING") continue;
        try {
          await prisma.partner.update({
            where: { id: leftover.id },
            data: {
              status: "REJECTED",
              rejectionNote: "Superseded by updated multi-sector application",
              sequentialNumber: null,
            },
          });
        } catch {
          /* best-effort cleanup of unused pending rows */
        }
      }

      const { invalidateAdminModerationUnread } = await import(
        "@/lib/server/admin-moderation-unread"
      );
      invalidateAdminModerationUnread();

      return NextResponse.json(
        {
          partnerId: createdIds[0],
          partnerIds: createdIds,
          sectors: businessSectors,
          status: "PENDING",
          reapplied: anyReapplied,
          unreadReapplyCount: maxUnread,
          countries: countryIso2s,
          message: anyReapplied
            ? "Your previous application was updated. An administrator will review the new request shortly."
            : businessSectors.length > 1
              ? "Applications received. Each selected sector will be reviewed separately."
              : "Application received. An administrator will review it shortly.",
        },
        { status: anyReapplied ? 200 : 201 },
      );
    } catch (dbError) {
      if (isDbOfflineError(dbError)) {
        console.warn("[partners application POST] DB offline — using file store");
        return saveViaFile(filePayload);
      }
      console.error("[partners application POST]", dbError);
      return saveViaFile(filePayload);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0]?.message ?? "Invalid application" },
        { status: 400 },
      );
    }
    console.error("[partners application POST]", error);
    return NextResponse.json(
      {
        error: isDbOfflineError(error)
          ? "Database is offline. Start Postgres (npm run db:up) and try again."
          : "Failed to submit application. Please try again.",
      },
      { status: 500 },
    );
  }
}
