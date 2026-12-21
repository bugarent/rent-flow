import { getTourBookingForPayment } from "@/lib/server/tour-booking-payment";
import { readPreferences } from "@/lib/server/preferences";
import { formatTourEuro } from "@/lib/tours/tour-start-price";
import { tourUi } from "@/lib/tours/tour-ui";

export const dynamic = "force-dynamic";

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
  const booking = bookingId ? await getTourBookingForPayment(bookingId) : null;
  const paid = booking?.paymentStatus === "PAID";
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
        {paid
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
            {tourUi(locale, "Paid online:", "ონლაინ გადახდილი:", "Оплачено онлайн:")} {formatTourEuro(booking.onlineEur)}
          </p>
          <p>
            {tourUi(
              locale,
              "Cash to the tour operator at the start",
              "ტუროპერატორს ტურის დაწყებისას ხელზე",
              "Туроператору наличными в начале тура",
            )}
            : {formatTourEuro(booking.cashDueEur)}
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-600">
          {tourUi(locale, "Booking not found.", "ჯავშანი ვერ მოიძებნა.", "Бронь не найдена.")}
        </p>
      )}
    </main>
  );
}
