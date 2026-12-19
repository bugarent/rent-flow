import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { prisma } from "@/lib/prisma";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import { listRejectedTourReviewsForPartner } from "@/lib/server/tour-reviews-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const active = await resolveActivePartner(session.user.id, session.user.email);
  if (!active?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const partner = await prisma.partner.findUnique({ where: { id: active.id } });
  if (!partner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const settings = await resolveCompanySettings(partner);
  if (primaryBusinessSector(settings.businessSectors) !== "tour") {
    return NextResponse.json({ error: "Tour cabinet only." }, { status: 403 });
  }
  const reviews = await listRejectedTourReviewsForPartner(
    partner.id,
    formatTourCode(settings.tourSequentialNumber) || "",
  );
  return NextResponse.json({ reviews }, { headers: { "Cache-Control": "no-store" } });
}
