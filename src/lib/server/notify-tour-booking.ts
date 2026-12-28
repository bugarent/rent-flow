import "server-only";

import { prisma } from "@/lib/prisma";
import { sendPartnerMail } from "@/lib/mail";
import { sendTelegramMessage } from "@/lib/telegram/bot";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { TOUR_PARTNER_EMAIL } from "@/lib/tours/dedicated-catalog";
import { PARTNER_BASE } from "@/lib/routes";
import { isTourBookingAwaitingPayment } from "@/lib/tours/tour-booking-visibility";

function noticeText(input: {
  reference: string;
  tourTitle: string;
  locationName: string;
  tourDate: string;
  timeslot: string;
  guest: string;
  phone: string;
  email: string;
  guests: number;
  totalEur: number;
  onlineEur?: number;
  cashDueEur?: number;
}) {
  const when = [input.tourDate, input.timeslot].filter(Boolean).join(" ");
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || "https://rentairportcars.com").replace(/\/$/, "");
  return [
    `ახალი ტურის ჯავშანი ${input.reference}`,
    input.tourTitle,
    input.locationName,
    `თარიღი: ${when || "—"}`,
    `სტუმარი: ${input.guest || "—"}`,
    `სტუმრები: ${input.guests}`,
    `ტელეფონი: ${input.phone || "—"}`,
    `ელფოსტა: ${input.email || "—"}`,
    `ჯამი: ${input.totalEur.toFixed(2)} €`,
    `ონლაინ: ${(input.onlineEur ?? 0).toFixed(2)} €`,
    `ხელზე ტურის დაწყებისას: ${(input.cashDueEur ?? input.totalEur).toFixed(2)} €`,
    `დაადასტურეთ პირად კაბინეტში: ${origin}${PARTNER_BASE}/bookings`,
  ].join("\n");
}

/** Email the tour partner, and Telegram when their bot chat is verified. */
export async function notifyTourPartnerOfBooking(bookingId: string) {
  const booking = await prisma.tourBooking.findUnique({ where: { id: bookingId } });
  if (!booking || isTourBookingAwaitingPayment(booking.paymentStatus)) return;
  let partner = await prisma.partner
    .findUnique({
      where: { id: booking.partnerId },
      include: { user: { select: { email: true } } },
    })
    .catch(() => null);
  if (!partner) {
    partner = await prisma.partner
      .findFirst({
        where: { email: TOUR_PARTNER_EMAIL },
        include: { user: { select: { email: true } } },
      })
      .catch(() => null);
  }
  const text = noticeText({
    reference: booking.reference,
    tourTitle: booking.tourTitle,
    locationName: booking.locationName,
    tourDate: booking.tourDate,
    timeslot: booking.timeslot,
    guest: `${booking.firstName} ${booking.lastName}`.trim(),
    phone: booking.phone,
    email: booking.email,
    guests: booking.guests,
    totalEur: Number(booking.totalEur) || 0,
    onlineEur: Number(booking.onlineEur) || 0,
    cashDueEur: Number(booking.cashDueEur) || Number(booking.totalEur) || 0,
  });
  const emails = new Set<string>();
  if (partner?.email) emails.add(partner.email.trim());
  if (partner?.user?.email) emails.add(partner.user.email.trim());
  if (partner) {
    try {
      const settings = await resolveCompanySettings(partner);
      if (settings.email) emails.add(settings.email.trim());
    } catch {
      /* company email is optional */
    }
  }
  await Promise.all(
    [...emails].filter((email) => email.includes("@")).map((to) =>
      sendPartnerMail({
        to,
        subject: `ახალი ტურის ჯავშანი ${booking.reference}`,
        text,
        event: "BOOKING_NEW",
        payload: { tourBookingId: booking.id, reference: booking.reference },
      }),
    ),
  );
  const chatId = partner?.telegramChatId?.trim();
  if (chatId && partner?.telegramVerifiedAt) {
    await sendTelegramMessage(chatId, text);
  }
}
