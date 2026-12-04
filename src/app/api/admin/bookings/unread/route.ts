import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/sessions";
import {
  getBookingUnreadTotal,
  listPartnerCancelledUnreadIds,
  listUnreadBookingIds,
  markAllBookingsRead,
  markBookingRead,
  markBookingsRead,
  pruneBookingUnread,
} from "@/lib/server/admin-booking-unread-store";
import { listAllFileBookings } from "@/lib/server/customer-bookings-store";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { createTtlCache } from "@/lib/server/ttl-cache";

/** Avoid re-pruning (and waking Neon) on every 15–20s admin poll. */
const pruneCache = createTtlCache<{ unreadTotal: number; unreadIds: string[]; partnerCancelledIds: string[] }>(
  30_000,
);

/** Only check whether the unread candidates still exist — never scan every booking id. */
async function existingAmong(candidateIds: string[]): Promise<Set<string>> {
  const ids = new Set<string>();
  const candidates = [...new Set(candidateIds.map(String).filter(Boolean))];
  if (!candidates.length) return ids;
  try {
    const { prisma } = await import("@/lib/prisma");
    const rows = await prisma.booking.findMany({
      where: { id: { in: candidates } },
      select: { id: true },
    });
    for (const row of rows) ids.add(row.id);
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/bookings/unread] prisma", error);
    }
  }
  try {
    const wanted = new Set(candidates);
    for (const b of await listAllFileBookings()) {
      if (wanted.has(b.id)) ids.add(b.id);
    }
  } catch {
    /* ignore */
  }
  return ids;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const cached = pruneCache.get();
    if (cached) {
      return NextResponse.json(cached, { headers: { "Cache-Control": "no-store" } });
    }

    const [unreadIds, partnerCancelledIds] = await Promise.all([
      listUnreadBookingIds(),
      listPartnerCancelledUnreadIds(),
    ]);
    const existing = await existingAmong([...unreadIds, ...partnerCancelledIds]);
    const unreadTotal = await pruneBookingUnread(existing);
    const [freshUnread, freshCancelled] = await Promise.all([
      listUnreadBookingIds(),
      listPartnerCancelledUnreadIds(),
    ]);
    const payload = {
      unreadTotal,
      unreadIds: freshUnread,
      partnerCancelledIds: freshCancelled,
    };
    pruneCache.set(payload);
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.warn("[admin/bookings/unread] GET", error);
    const unreadTotal = await getBookingUnreadTotal();
    return NextResponse.json(
      { unreadTotal, unreadIds: [] as string[], partnerCancelledIds: [] as string[] },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      markAll?: boolean;
      markRead?: string;
      markReadIds?: string[];
    };

    if (body.markAll) {
      await markAllBookingsRead();
    } else if (Array.isArray(body.markReadIds) && body.markReadIds.length) {
      await markBookingsRead(body.markReadIds);
    } else if (body.markRead) {
      await markBookingRead(String(body.markRead));
    }

    pruneCache.clear();
    const unreadTotal = await getBookingUnreadTotal();
    return NextResponse.json(
      { ok: true, unreadTotal },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.warn("[admin/bookings/unread] POST", error);
    return NextResponse.json({ error: "Failed to update unread" }, { status: 500 });
  }
}
