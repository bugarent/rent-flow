import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { normalizeCabinetIso2 } from "@/lib/partners/country-cabinet";
import { resolveActivePartner, resolveRootPartner } from "@/lib/server/active-partner";
import {
  createCountryCabinetApplication,
  listCountryCabinetsForParent,
} from "@/lib/server/partner-country-cabinets-store";
import { assertAllowedOperatingCountries } from "@/lib/server/partner-operating-countries";

export const dynamic = "force-dynamic";

const snapshotSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  officeCountry: z.string().trim().min(1).max(80),
  address: z.string().trim().min(1).max(200),
  clientLanguages: z.array(z.string().trim().min(2).max(8)).min(1),
  countryIso2: z.string().length(2),
  phone: z.string().trim().min(8).max(32),
  phoneCountryIso2: z.string().length(2),
  messengers: z.array(z.string().trim().min(2).max(20)).min(1),
  secondaryPhone: z.string().trim().min(8).max(32),
  secondaryPhoneCountryIso2: z.string().length(2),
  secondaryMessengers: z.array(z.string().trim().min(2).max(20)).min(1),
  website: z.string().trim().max(200).optional().default(""),
  noWebsite: z.boolean().optional().default(false),
});

export async function GET() {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const root = await resolveRootPartner(session.user.id, session.user.email);
  if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });

  const active = await resolveActivePartner(session.user.id, session.user.email);
  const rows = await listCountryCabinetsForParent(root.id);
  return NextResponse.json({
    parentPartnerId: root.id,
    activePartnerId: active?.id || root.id,
    applications: rows.map((row) => ({
      id: row.id,
      status: row.status,
      countryIso2: row.countryIso2,
      countryName: worldCountryName(row.countryIso2),
      childPartnerId: row.childPartnerId,
      rejectionNote: row.rejectionNote,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  });
}

export async function POST(req: Request) {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = snapshotSchema.parse(await req.json());
    const countryIso2 = normalizeCabinetIso2(body.countryIso2);
    if (!countryIso2) {
      return NextResponse.json({ error: "Country is required" }, { status: 400 });
    }
    if (!body.noWebsite && body.website.trim().length < 4) {
      return NextResponse.json({ error: "Website is required" }, { status: 400 });
    }

    const countryError = await assertAllowedOperatingCountries([countryIso2]);
    if (countryError) {
      return NextResponse.json({ error: countryError }, { status: 400 });
    }

    const root = await resolveRootPartner(session.user.id, session.user.email);
    if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });

    const row = await createCountryCabinetApplication({
      parentPartnerId: root.id,
      parentEmail: root.email || session.user.email || "",
      parentCompanyName: root.companyName,
      snapshot: {
        ...body,
        countryIso2,
        website: body.noWebsite ? "" : body.website.trim(),
      },
    });

    return NextResponse.json(
      {
        id: row.id,
        status: row.status,
        countryIso2: row.countryIso2,
        message: "Country cabinet application sent for moderation.",
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not submit";
    if (message === "country_cabinet_exists") {
      return NextResponse.json({ error: "This country cabinet already exists." }, { status: 409 });
    }
    if (message === "country_cabinet_pending") {
      return NextResponse.json(
        { error: "An application for this country is already pending moderation." },
        { status: 409 },
      );
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid application" }, { status: 400 });
    }
    console.error("[country-cabinets POST]", error);
    return NextResponse.json({ error: "Could not submit application" }, { status: 500 });
  }
}
