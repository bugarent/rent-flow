import { NextResponse } from "next/server";
import { getPartnerSession } from "@/lib/auth/sessions";
import {
  confirmPendingCarBooking,
  listFleetPartnerPendingResponseIds,
} from "@/lib/server/partner-booking-pending-response";
import { markPartnerBookingConfirmed } from "@/lib/server/partner-booking-response-store";
import { assertPartnerOwnsBooking, resolvePartnerId } from "@/lib/server/partner-booking-access";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Fleet bookings still waiting for the partner to confirm or reject. */
export async function GET() {
  const session = await getPartnerSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const unreadIds = await listFleetPartnerPendingResponseIds(session);
    return NextResponse.json({ unreadTotal: unreadIds.length, unreadIds }, { headers: NO_STORE });
  } catch (error) {
    console.warn("[partners/bookings/pending-response] list", error);
    return NextResponse.json({ unreadTotal: 0, unreadIds: [] }, { headers: NO_STORE });
  }
}

/** Partner reviewed the booking and is handling it. */
export async function POST(req: Request) {
  const session = await getPartnerSession();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { bookingId?: string };
  const bookingId = String(body.bookingId || "").trim();
  if (!bookingId) return NextResponse.json({ error: "bookingId required" }, { status: 400 });

  const partnerId = await resolvePartnerId(session);
  if (!partnerId) return NextResponse.json({ error: "Partner profile required" }, { status: 403 });
  const owned = await assertPartnerOwnsBooking(bookingId, partnerId, session.user);
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  try {
    await markPartnerBookingConfirmed(bookingId);
  } catch (error) {
    console.warn("[partners/bookings/pending-response] save", error);
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
  await confirmPendingCarBooking(bookingId, owned.kind);
  const unreadIds = (await listFleetPartnerPendingResponseIds(session)).filter((id) => id !== bookingId);
  return NextResponse.json({ ok: true, unreadTotal: unreadIds.length, unreadIds }, { headers: NO_STORE });
}
