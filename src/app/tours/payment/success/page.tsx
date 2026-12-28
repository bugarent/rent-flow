import type { Metadata } from "next";
import { getTourBookingForPayment, syncTourBogPayment } from "@/lib/server/tour-booking-payment";
import { readPreferences } from "@/lib/server/preferences";
import { formatTourEuro } from "@/lib/tours/tour-start-price";
import { tourUi } from "@/lib/tours/tour-ui";
import { BookingReturnRedirect } from "@/components/layout/booking-return-redirect";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return {
    robots: { index: false, follow: false },
    title: tourUi(locale, "Tour booking confirmed", "ტურის ჯავშანი დადასტურებულია", "Бронь тура подтверждена"),
  };
}

export default async function TourPaymentSuccessPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale }, sp] = await Promise.all([
    readPreferences(),
    searchParams || Promise.resolve({} as Record<string, string | string[] | undefined>),
  ]);
  const bookingId = String(Array.isArray(sp.bookingId) ? sp.bookingId[0] : sp.bookingId || "").trim();
  let booking = bookingId ? await getTourBookingForPayment(bookingId) : null;
  if (booking?.paymentStatus === "UNPAID") {
    await syncTourBogPayment(booking);
    booking = await getTourBookingForPayment(bookingId);
  }
  const held = booking?.paymentStatus === "HELD" || booking?.paymentStatus === "CAPTURING";
  const paid = booking?.paymentStatus === "PAID";
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
        {held || paid
          ? tourUi(locale, "Tour booking confirmed", "ტურის ჯავშანი დადასტურებულია", "Бронь тура подтверждена")
          : tourUi(locale, "Payment is being checked", "გადახდა მოწმდება", "Оплата проверяется")}
      </h1>
      {booking ? (
        <div className="mt-4 space-y-2 text-sm text-slate-700">
          <p>
            {tourUi(locale, "Number:", "ნომერი:", "Номер:")}{" "}
            <span className="font-extrabold">{booking.reference}</span>
          </p>
          <p>
            {held
              ? tourUi(locale, "Held on your card:", "ბარათზე დაბლოკილია:", "Заблокировано на карте:")
              : tourUi(locale, "Paid online:", "ონლაინ გადახდილი:", "Оплачено онлайн:")}{" "}
            {formatTourEuro(booking.onlineEur)}
          </p>
          <p>
            {tourUi(
              locale,
              "The amount is charged after the tour ends.",
              "თანხა ჩამოიჭრება ტურის დასრულების შემდეგ.",
              "Сумма списывается после окончания тура.",
            )}
          </p>
          {booking.cashDueEur > 0 ? (
            <p>
              {tourUi(locale, "Pay the tour operator in cash at the start", "ტუროპერატორს ტურის დაწყებისას ხელზე", "Туроператору наличными в начале тура")}:{" "}
              <span className="font-extrabold">{formatTourEuro(booking.cashDueEur)}</span>
            </p>
          ) : null}
          <BookingReturnRedirect locale={locale} target="tours" />
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-600">
          {tourUi(locale, "Booking not found.", "ჯავშანი ვერ მოიძებნა.", "Бронь не найдена.")}
        </p>
      )}
    </main>
  );
}
