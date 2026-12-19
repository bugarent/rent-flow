export default async function TourPaymentFailPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = (await searchParams) || {};
  const ref = String(Array.isArray(sp.ref) ? sp.ref[0] : sp.ref || "").trim();
  return (
    <main className="mx-auto w-full max-w-lg px-4 py-10">
      <h1 className="text-2xl font-extrabold text-[#0b1f4b]">გადახდა ვერ დასრულდა</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">
        ონლაინ თანხა არ ჩამოიჭრა. შეგიძლიათ დაბრუნდეთ ტურის გვერდზე და სცადოთ თავიდან.
        {ref ? ` ჯავშნის ნომერი: ${ref}.` : ""}
      </p>
      <a href="/tours" className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-[#0b1f4b] px-4 text-sm font-bold text-white">
        ტურებზე დაბრუნება
      </a>
    </main>
  );
}
