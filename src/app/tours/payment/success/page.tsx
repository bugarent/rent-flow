import { getTourBookingForPayment } from "@/lib/server/tour-booking-payment";
import { formatTourEuro } from "@/lib/tours/tour-start-price";

export const dynamic = "force-dynamic";

export default async function TourPaymentSuccessPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) || {};
  const bookingId = String(Array.isArray(sp.bookingId) ? sp.bookingId[0] : sp.bookingId || "").trim();
  const booking = bookingId ? await getTourBookingForPayment(bookingId) : null;
  const paid = booking?.paymentStatus === "PAID";
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
        {paid ? "ტურის ჯავშანი დადასტურებულია" : "გადახდა მოწმდება"}
      </h1>
      {booking ? (
        <div className="mt-4 space-y-2 text-sm text-slate-700">
          <p>
            ნომერი: <span className="font-extrabold">{booking.reference}</span>
          </p>
          <p>ონლაინ გადახდილი: {formatTourEuro(booking.onlineEur)}</p>
          <p>ტუროპერატორს ტურის დაწყებისას ხელზე: {formatTourEuro(booking.cashDueEur)}</p>
        </div>
      ) : (
        <p className="mt-4 text-sm text-slate-600">ჯავშანი ვერ მოიძებნა.</p>
      )}
    </main>
  );
}
