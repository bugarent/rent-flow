"use client";

import { useEffect, useState } from "react";
import { useAdminLocale } from "@/components/providers/admin-locale-context";
import { TourRejectedReviewsList } from "@/components/tours/tour-rejected-reviews-list";
import { uiText } from "@/lib/i18n/ui-text";
import type { TourReviewAdminRow } from "@/lib/tours/tour-review-types";

export function AdminTourPartnerRejectedReviews({ partnerCode }: { partnerCode: string }) {
  const { locale } = useAdminLocale();
  const [reviews, setReviews] = useState<TourReviewAdminRow[]>([]);

  useEffect(() => {
    if (!partnerCode) return;
    let cancelled = false;
    fetch(`/api/admin/tour-reviews?partnerCode=${encodeURIComponent(partnerCode)}&status=REJECTED`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { reviews: [] }))
      .then((data) => {
        if (!cancelled && Array.isArray(data.reviews)) setReviews(data.reviews);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [partnerCode]);

  return (
    <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
      <h2 className="text-base font-extrabold text-[#0b1f4b]">
        {uiText(locale, "Rejected reviews", "უარყოფილი შეფასებები", "Отклонённые отзывы")}
      </h2>
      <div className="mt-3">
        <TourRejectedReviewsList locale={locale} reviews={reviews} />
      </div>
    </section>
  );
}
