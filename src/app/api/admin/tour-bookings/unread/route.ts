import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { listTourBookingIds } from "@/lib/server/tour-listings-store";
import {
  listTourBookingUnread,
  markTourBookingRead,
  pruneTourBookingUnread,
  unseenAdminTourBookingIds,
} from "@/lib/server/tour-booking-unread-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const ids = await listTourBookingIds();
    await pruneTourBookingUnread(ids);
    const unreadIds = await unseenAdminTourBookingIds(ids);
    return NextResponse.json({ unreadTotal: unreadIds.length, unreadIds });
  } catch (error) {
    console.warn("[tour-bookings/unread]", error);
    const unreadIds = await listTourBookingUnread("admin");
    return NextResponse.json({ unreadTotal: unreadIds.length, unreadIds });
  }
}

export async function POST(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = String(body && typeof body === "object" ? (body as { id?: string }).id || "" : "");
  if (!id) return NextResponse.json({ error: "Missing booking" }, { status: 400 });
  await markTourBookingRead(id, "admin");
  const unreadIds = await unseenAdminTourBookingIds(await listTourBookingIds());
  return NextResponse.json({ ok: true, unreadTotal: unreadIds.length, unreadIds });
}
