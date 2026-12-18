import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import { listTourBookingFlags, listTourBookingIds } from "@/lib/server/tour-listings-store";
import { markTourBookingRead, unseenPartnerTourBookingIds } from "@/lib/server/tour-booking-unread-store";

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
    partnerCode: formatTourCode(settings.tourSequentialNumber) || "",
  };
}

export const dynamic = "force-dynamic";

export async function GET() {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ unreadTotal: 0, unreadIds: [] });
  try {
    const unreadIds = await unseenPartnerTourBookingIds(
      await listTourBookingFlags(partner.partnerId, partner.partnerCode),
    );
    return NextResponse.json({ unreadTotal: unreadIds.length, unreadIds });
  } catch {
    return NextResponse.json({ unreadTotal: 0, unreadIds: [] });
  }
}

export async function POST(request: Request) {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const id = String(body && typeof body === "object" ? (body as { id?: string }).id || "" : "");
  if (!id) return NextResponse.json({ error: "Missing booking" }, { status: 400 });
  const mine = new Set(await listTourBookingIds(partner.partnerId, partner.partnerCode));
  if (!mine.has(id)) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  await markTourBookingRead(id, "partner");
  const unreadIds = (await unseenPartnerTourBookingIds(await listTourBookingFlags(partner.partnerId, partner.partnerCode))).filter(
    (item) => item !== id,
  );
  return NextResponse.json({ ok: true, unreadTotal: unreadIds.length, unreadIds });
}
