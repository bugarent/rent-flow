import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/seo/config";
import { isBookingVisibleBeforePaymentGate } from "@/lib/bookings/payment-visibility";
import { isWithinBookingRetention } from "@/lib/bookings/retention";
import type { BookingInfoDetailPayload } from "@/lib/server/booking-info/types";

const KEY_STORE = "bookings/guest-booking-link-key.json";
const ID_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

let cachedKey = "";

function keyFrom(rows: Array<{ payload: unknown }>) {
  const payload = rows[0]?.payload as { key?: unknown } | undefined;
  return typeof payload?.key === "string" && payload.key.length >= 32 ? payload.key : "";
}

async function readKey() {
  const rows = await prisma.$queryRaw<Array<{ payload: unknown }>>`
    SELECT "payload" FROM "JsonStore" WHERE "key" = ${KEY_STORE} LIMIT 1`;
  return keyFrom(rows);
}

/** One random signing key for every host, created once and never replaced. */
async function signingKey(create: boolean) {
  if (cachedKey) return cachedKey;
  let key = await readKey();
  if (!key && create) {
    const payload = JSON.stringify({ key: randomBytes(32).toString("base64url") });
    await prisma.$executeRaw`
      INSERT INTO "JsonStore" ("key", "payload", "updatedAt")
      VALUES (${KEY_STORE}, ${payload}::jsonb, CURRENT_TIMESTAMP)
      ON CONFLICT ("key") DO NOTHING`;
    key = await readKey();
  }
  if (key) cachedKey = key;
  return key;
}

function sign(key: string, bookingId: string, email: string) {
  return createHmac("sha256", key)
    .update(`guest-booking-link:${bookingId}:${email.trim().toLowerCase()}`)
    .digest("base64url");
}

/** Private link that opens one booking for the customer who received the email. */
export async function guestBookingLink(bookingId: string, email: string): Promise<string> {
  const id = bookingId.trim();
  if (!ID_PATTERN.test(id) || !email.trim()) return "";
  try {
    const key = await signingKey(true);
    if (!key) return "";
    return `${SITE_URL}/booking/view/${id}/${sign(key, id, email)}`;
  } catch (error) {
    console.warn("[guest-booking-link] could not build link", error);
    return "";
  }
}

async function bookingAccess(id: string) {
  try {
    const row = await prisma.booking.findUnique({
      where: { id },
      select: { guestEmail: true, pickupAt: true, paymentProvider: true, paymentStatus: true },
    });
    if (row) return row;
  } catch {
    /* file store below */
  }
  const { getFileBooking } = await import("@/lib/server/customer-bookings-store");
  return getFileBooking(id);
}

export async function loadGuestBookingFromLink(
  bookingId: string,
  token: string,
): Promise<BookingInfoDetailPayload | null> {
  if (!ID_PATTERN.test(bookingId) || !TOKEN_PATTERN.test(token)) return null;
  const key = await signingKey(false);
  if (!key) return null;
  const access = await bookingAccess(bookingId);
  const email = String(access?.guestEmail || "");
  if (!access || !email.trim()) return null;
  const expected = Buffer.from(sign(key, bookingId, email));
  const given = Buffer.from(token);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  if (!isWithinBookingRetention(access.pickupAt)) return null;
  if (
    !isBookingVisibleBeforePaymentGate({
      paymentProvider: access.paymentProvider,
      paymentStatus: access.paymentStatus,
    })
  ) {
    return null;
  }
  const { loadBookingInfoDetail } = await import("@/lib/server/booking-info/load");
  const detail = await loadBookingInfoDetail(bookingId);
  if (!detail) return null;
  const { adminRefundAlerts: _adminOnly, ...guest } = detail;
  return guest;
}
