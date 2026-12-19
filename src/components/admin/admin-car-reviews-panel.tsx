"use client";

import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { uiText } from "@/lib/i18n/ui-text";
import {
  ResponsiveDataList,
  MobileDataCard,
  MobileDataRow,
} from "@/components/ui/responsive-data-list";

export type ModerationReviewView = {
  id: string;
  vehicleQuality: number;
  hostCommunication: number;
  deliveryServiceQuality: number;
  averageRating: number;
  comment: string;
  status: string;
  partnerName: string;
  authorName: string;
  carLabel: string;
};

export function AdminCarReviewsPanel({
  reviews,
  reviewsError,
  reviewsDbOffline,
}: {
  reviews: ModerationReviewView[];
  reviewsError: string;
  reviewsDbOffline: boolean;
}) {
  const { locale, dictionary } = useAdminLocale();
  const noReviews = uiText(locale, "No reviews yet.", "შეფასებები ჯერ არ არის.", "Отзывов пока нет.");
  const dbOfflineHint = uiText(
    locale,
    "No data while the database is offline.",
    "ბაზა მიუწვდომელია — მონაცემები არ ჩანს.",
    "База недоступна — данных нет.",
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-lg font-extrabold text-[#0b1f4b]">{dictionary.pages.reviews.title}</h2>
      <p className="mt-1 text-sm text-slate-500">{dictionary.pages.reviews.body}</p>

      {(reviewsDbOffline || reviewsError) && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <p className="font-semibold">
            {reviewsDbOffline ? "Database offline — connection refused" : "Could not load reviews"}
          </p>
          <p className="mt-1 leading-relaxed">{reviewsError}</p>
        </div>
      )}

      <ResponsiveDataList
        className="mt-5"
        desktop={
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Partner</th>
                  <th className="p-3">Author</th>
                  <th className="p-3">Car</th>
                  <th className="p-3">Scores</th>
                  <th className="p-3">Avg</th>
                  <th className="p-3">Comment</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {reviews.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500">
                      {reviewsDbOffline ? dbOfflineHint : noReviews}
                    </td>
                  </tr>
                ) : (
                  reviews.map((r, i) => (
                    <tr key={r.id} className="border-t align-top">
                      <td className="p-3 font-bold">#{i + 1}</td>
                      <td className="p-3">{r.partnerName}</td>
                      <td className="p-3">{r.authorName}</td>
                      <td className="p-3">{r.carLabel}</td>
                      <td className="p-3">
                        V{r.vehicleQuality} / H{r.hostCommunication} / D{r.deliveryServiceQuality}
                      </td>
                      <td className="p-3">{r.averageRating.toFixed(1)}</td>
                      <td className="max-w-xs p-3">{r.comment}</td>
                      <td className="p-3">{r.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        }
        mobile={
          reviews.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              {reviewsDbOffline ? dbOfflineHint : noReviews}
            </p>
          ) : (
            reviews.map((r, i) => (
              <MobileDataCard key={r.id}>
                <MobileDataRow label="#">#{i + 1}</MobileDataRow>
                <MobileDataRow label="Partner">{r.partnerName}</MobileDataRow>
                <MobileDataRow label="Author">{r.authorName}</MobileDataRow>
                <MobileDataRow label="Car">{r.carLabel}</MobileDataRow>
                <MobileDataRow label="Scores">
                  V{r.vehicleQuality} / H{r.hostCommunication} / D{r.deliveryServiceQuality}
                </MobileDataRow>
                <MobileDataRow label="Avg">{r.averageRating.toFixed(1)}</MobileDataRow>
                <MobileDataRow label="Comment">
                  <span className="whitespace-pre-wrap text-end">{r.comment || "—"}</span>
                </MobileDataRow>
                <MobileDataRow label="Status">{r.status}</MobileDataRow>
              </MobileDataCard>
            ))
          )
        }
      />
    </section>
  );
}
