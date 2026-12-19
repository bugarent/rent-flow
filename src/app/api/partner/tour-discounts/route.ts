import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import {
  getTourBookingSettings,
  partnerTourDiscountPercent,
  savePartnerTourDiscount,
} from "@/lib/server/tour-booking-settings-store";

async function tourPartner() {
  const session = await requirePartnerApi();
  if (!session?.user) return null;
  const active = await resolveActivePartner(session.user.id, session.user.email);
  if (!active?.id) return null;
  const partner = await prisma.partner.findUnique({ where: { id: active.id } });
  if (!partner) return null;
  const settings = await resolveCompanySettings(partner);
  if (primaryBusinessSector(settings.businessSectors) !== "tour") return null;
  return {
    partnerId: partner.id,
    partnerCode: formatTourCode(settings.tourSequentialNumber) || partner.id,
  };
}

export async function GET() {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner access required" }, { status: 403 });
  const settings = await getTourBookingSettings();
  return NextResponse.json(
    {
      percent: partnerTourDiscountPercent(settings, [partner.partnerCode, partner.partnerId]),
      depositPercent: settings.depositPercent,
      siteDiscountPercent: settings.siteDiscountPercent,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(req: Request) {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner access required" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { percent?: unknown } | null;
  const percent = Math.trunc(Number(body?.percent));
  if (!Number.isInteger(percent) || percent < 0 || percent > 90) {
    return NextResponse.json({ error: "Enter a discount from 0 to 90" }, { status: 400 });
  }
  const settings = await savePartnerTourDiscount([partner.partnerCode, partner.partnerId], percent);
  return NextResponse.json({
    ok: true,
    percent: partnerTourDiscountPercent(settings, [partner.partnerCode, partner.partnerId]),
  });
}
