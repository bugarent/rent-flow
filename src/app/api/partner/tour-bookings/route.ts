import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { formatTourCode } from "@/lib/ids";
import { getTourBookingOwner, listTourBookings, setTourBookingStatus } from "@/lib/server/tour-listings-store";
import { markTourBookingRead } from "@/lib/server/tour-booking-unread-store";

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

export async function GET() {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const bookings = await listTourBookings(partner.partnerId, partner.partnerCode);
  return NextResponse.json({ bookings });
}

export async function PATCH(request: Request) {
  const partner = await tourPartner();
  if (!partner) return NextResponse.json({ error: "Tour partner only" }, { status: 403 });
  const body = await request.json().catch(() => null);
  const id = String(body && typeof body === "object" ? (body as { id?: string }).id || "" : "");
  const status = String(body && typeof body === "object" ? (body as { status?: string }).status || "" : "");
  const cancelReason = String(body && typeof body === "object" ? (body as { cancelReason?: string }).cancelReason || "" : "");
  if (!id) return NextResponse.json({ error: "Missing booking" }, { status: 400 });
  if (status === "CANCELLED" && !cancelReason.trim()) {
    return NextResponse.json({ error: "Write the cancellation reason" }, { status: 400 });
  }
  const owner = await getTourBookingOwner(id);
  if (!owner || (owner.partnerId !== partner.partnerId && owner.partnerCode !== partner.partnerCode)) {
    return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  }
  try {
    const saved = await setTourBookingStatus(id, status, cancelReason);
    await markTourBookingRead(id, "partner");
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 400 });
  }
}
