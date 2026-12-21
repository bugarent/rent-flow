import type { Metadata } from "next";
import { readPreferences } from "@/lib/server/preferences";
import { tourUi } from "@/lib/tours/tour-ui";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return {
    robots: { index: false, follow: false },
    title: tourUi(locale, "Payment could not be completed", "გადახდა ვერ დასრულდა", "Оплату не удалось завершить"),
  };
}

export default async function TourPaymentFailPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ locale }, sp] = await Promise.all([
    readPreferences(),
    searchParams || Promise.resolve({} as Record<string, string | string[] | undefined>),
  ]);
  const ref = String(Array.isArray(sp.ref) ? sp.ref[0] : sp.ref || "").trim();
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">
        {tourUi(locale, "Payment could not be completed", "გადახდა ვერ დასრულდა", "Оплату не удалось завершить")}
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">
        {tourUi(
          locale,
          "The online amount was not charged. You can return to the tour page and try again.",
          "ონლაინ თანხა არ ჩამოიჭრა. შეგიძლიათ დაბრუნდეთ ტურის გვერდზე და სცადოთ თავიდან.",
          "Онлайн-сумма не списана. Можно вернуться на страницу тура и попробовать снова.",
        )}
        {ref
          ? ` ${tourUi(locale, "Booking number:", "ჯავშნის ნომერი:", "Номер брони:")} ${ref}.`
          : ""}
      </p>
      <a href="/tours" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-bold text-white">
        {tourUi(locale, "Back to tours", "ტურებზე დაბრუნება", "Вернуться к турам")}
      </a>
    </main>
  );
}
