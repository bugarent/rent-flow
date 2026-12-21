import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { PARTNER_BASE } from "@/lib/routes";
import { prisma } from "@/lib/prisma";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { parseBusinessSectors, primaryBusinessSector } from "@/lib/partners/business-sectors";
import { readPartnerLocale, readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { formatTourCode } from "@/lib/ids";
import { isDbOfflineError } from "@/lib/server/db-errors";
import { listRejectedTourReviewsForPartner } from "@/lib/server/tour-reviews-store";
import { TourRejectedReviewsList } from "@/components/tours/tour-rejected-reviews-list";
import { tourUi } from "@/lib/tours/tour-ui";

/** Rejected guest reviews for a tour partner. Fleet partners stay on the calendar. */
export default async function PartnerTourReviewsPage() {
  const session = await requirePartner();
  const locale = await readPartnerLocale();
  let partnerId = "";
  let settings = parseCompanySettings(null);
  try {
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (active?.id) {
      const partner = await prisma.partner.findUnique({
        where: { id: active.id },
        select: { id: true, companySettings: true },
      });
      if (partner) {
        partnerId = partner.id;
        settings = await resolveCompanySettings(partner);
      }
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const sectors = parseBusinessSectors(settings.businessSectors);
  const remembered = await readPartnerPrimarySector();
  const tourCabinet =
    primaryBusinessSector(sectors) === "tour" || (sectors.length === 0 && remembered === "tour");
  if (!tourCabinet) redirect(PARTNER_BASE);

  const reviews = partnerId
    ? await listRejectedTourReviewsForPartner(partnerId, formatTourCode(settings.tourSequentialNumber) || "").catch(() => [])
    : [];

  return (
    <div className="min-h-screen bg-[#eef2f7]">
      <div className="mx-auto w-full max-w-3xl px-4 py-5 sm:py-6">
        <h1 className="text-xl font-extrabold text-[#0b1f4b] sm:text-2xl">
          {tourUi(locale, "Rejected reviews", "უარყოფილი შეფასებები", "Отклонённые отзывы")}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          {tourUi(
            locale,
            "Reviews the administrator rejected stay here and are not shown on the public tour page.",
            "ადმინისტრატორის უარყოფილი შეფასებები აქ რჩება და საჯარო ტურის გვერდზე არ ჩანს.",
            "Отзывы, отклонённые администратором, остаются здесь и не показываются на странице тура.",
          )}
        </p>
        <div className="mt-4">
          <TourRejectedReviewsList locale={locale} reviews={reviews} />
        </div>
      </div>
    </div>
  );
}
