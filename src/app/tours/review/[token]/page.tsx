import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TourReviewInviteForm } from "@/components/tours/tour-review-invite-form";
import { TourReviewsPanel } from "@/components/tours/tour-reviews-panel";
import { getTourReviewInvite } from "@/lib/server/tour-review-invites";
import { readPreferences } from "@/lib/server/preferences";
import { tourUi } from "@/lib/tours/tour-ui";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  return {
    robots: { index: false, follow: false },
    title: tourUi(locale, "Tour review", "ტურის შეფასება", "Отзыв о туре"),
  };
}

export default async function TourReviewInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const [{ token }, { locale }] = await Promise.all([params, readPreferences()]);
  const invite = await getTourReviewInvite(token);
  if (!invite) notFound();
  const pageLocale = locale || invite.locale;
  const tx = (en: string, ka: string, ru: string) => tourUi(pageLocale, en, ka, ru);

  return (
    <article className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-8">
      <h1 className="text-2xl font-extrabold leading-tight text-[#0b1f4b] sm:text-3xl">{invite.tourTitle}</h1>
      <p className="mt-2 text-sm text-slate-600">
        {tx("Rate this tour after your visit.", "შეაფასეთ ეს ტური ვიზიტის შემდეგ.", "Оцените этот тур после визита.")}
      </p>
      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <TourReviewsPanel locale={pageLocale} summary={invite.summary} reviews={invite.reviews} />
      </div>
      {invite.submitted ? (
        <p className="mt-6 text-sm font-semibold text-[#15803d]">
          {tx("Thank you. This review was already sent.", "გმადლობთ. ეს შეფასება უკვე გაიგზავნა.", "Спасибо. Этот отзыв уже отправлен.")}
        </p>
      ) : !invite.ended ? (
        <p className="mt-6 text-sm font-semibold text-slate-700">
          {tx("The review form opens after the tour ends.", "შეფასების ფორმა გაიხსნება ტურის დასრულების შემდეგ.", "Форма отзыва откроется после окончания тура.")}
        </p>
      ) : (
        <TourReviewInviteForm token={invite.token} locale={pageLocale} />
      )}
    </article>
  );
}
