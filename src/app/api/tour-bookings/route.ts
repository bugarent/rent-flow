import { NextResponse } from "next/server";
import { getCatalogTour, createTourBooking } from "@/lib/server/tour-listings-store";
import { clearToursPageCache } from "@/lib/server/tours-page";
import { markTourBookingUnread } from "@/lib/server/tour-booking-unread-store";
import { notifyTourPartnerOfBooking } from "@/lib/server/notify-tour-booking";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid booking" }, { status: 400 });
  }
  const slug = String((body as { slug?: string }).slug || "").trim();
  const tour = await getCatalogTour(slug);
  if (!tour) return NextResponse.json({ error: "Tour not found" }, { status: 404 });
  const tourDate = String((body as { tourDate?: string }).tourDate || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tourDate)) {
    return NextResponse.json({ error: "Choose a date" }, { status: 400 });
  }
  const timeslot = String((body as { timeslot?: string }).timeslot || tour.timeslots[0] || "");
  const { isTourSlotBookable, normalizeTourTimeslot } = await import("@/lib/tours/tour-booking-window");
  const chosenTime = normalizeTourTimeslot(timeslot);
  const listed = tour.timeslots.map((slot) => String(slot || "").trim()).filter(Boolean);
  const allowed = tour.guestChoosesTime
    ? Boolean(chosenTime)
    : listed.length
      ? listed.includes(timeslot) || listed.includes(chosenTime)
      : Boolean(chosenTime || timeslot);
  if (!allowed || !isTourSlotBookable(tourDate, chosenTime || timeslot, tour.countryIso2)) {
    return NextResponse.json({ error: "Choose a date and time at least 24 hours from now" }, { status: 400 });
  }
  const lines = Array.isArray((body as { lines?: unknown }).lines)
    ? ((body as { lines: { ticketId?: string; qty?: number }[] }).lines || []).map((line) => ({
        ticketId: String(line.ticketId || ""),
        qty: Number(line.qty) || 0,
      }))
    : [];
  try {
    const saved = await createTourBooking({
      tour,
      tourDate,
      timeslot: chosenTime || timeslot,
      language: String((body as { language?: string }).language || tour.languages[0] || ""),
      lines,
      firstName: String((body as { firstName?: string }).firstName || "").trim(),
      lastName: String((body as { lastName?: string }).lastName || "").trim(),
      email: String((body as { email?: string }).email || "").trim(),
      phone: String((body as { phone?: string }).phone || "").trim(),
      travelerNames: String((body as { travelerNames?: string }).travelerNames || "").trim(),
      specialRequirements: String((body as { specialRequirements?: string }).specialRequirements || "").trim(),
      place: String((body as { place?: string }).place || "").trim(),
    });
    clearToursPageCache();
    if (!saved.paymentRequired) {
      try {
        await markTourBookingUnread(saved.id);
        await notifyTourPartnerOfBooking(saved.id);
      } catch (noticeError) {
        console.warn("[tour-bookings] partner notice failed", noticeError);
      }
    }
    return NextResponse.json(saved);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Booking failed";
    const unavailable = /table|tourBooking|does not exist|connect|timeout|terminated/i.test(message);
    return NextResponse.json(
      { error: unavailable ? "Booking could not be saved. Try again in a moment." : message },
      { status: unavailable ? 503 : 400 },
    );
  }
}
