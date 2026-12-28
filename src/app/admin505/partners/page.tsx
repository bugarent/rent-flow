import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/guards";
import { RacInlineLoader } from "@/components/layout/route-loading-spinner";
import { PartnersManager } from "@/components/admin/partners-manager";
import { readAdminLocale } from "@/lib/server/admin-preferences";
import { getAdminDictionary } from "@/lib/i18n/admin-dictionaries";
import {
  filterDirectoryPartners,
  loadAdminPartnerRows,
} from "@/lib/server/admin-partner-rows";
import { withFleetLinks } from "@/lib/server/tour-directory-fleet-links";
import { loadBookingCustomers } from "@/lib/server/load-booking-customers";
import { BookingCustomersPanel } from "@/components/admin/booking-customers-panel";
import { PartnerCountryStats } from "@/components/admin/partner-country-stats";
import { partnerCountryStats } from "@/lib/admin/partner-country-stats";
import { uiText } from "@/lib/i18n/ui-text";
import { PartnerMailFromPanel } from "@/components/admin/partner-broadcast/partner-mail-from-panel";
import { readPartnerMailFrom } from "@/lib/server/partner-mail-from";
import {
  parseAdminPartnersSection,
  parseAdminReviewKind,
} from "@/lib/admin/admin-partners-section";
import {
  AdminPartnersSectionTabs,
  AdminReviewKindTabs,
} from "@/components/admin/admin-partners-section-tabs";
import { AdminCarReviewsPanel } from "@/components/admin/admin-car-reviews-panel";
import { loadAdminCarReviews } from "@/lib/server/admin-car-reviews";
import { TourReviewsManager } from "@/components/admin/tour-reviews-manager";
import { listCatalogTours } from "@/lib/server/tour-listings-store";
import { loadAdminTourReviews } from "@/lib/server/tour-reviews-store";
import { BusinessPartnersShell } from "@/components/admin/business-partners/shell";
import { AdminLoading, AdminPageHeading } from "@/components/admin/admin-page-heading";
import { ADMIN_BASE } from "@/lib/routes";

export default async function AdminPartnersPage({
  searchParams,
}: {
  searchParams: Promise<{
    section?: string;
    tab?: string;
    reviewKind?: string;
    partnerTab?: string;
  }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const locale = await readAdminLocale();
  const t = getAdminDictionary(locale);
  const section = parseAdminPartnersSection(sp.section, sp.tab);
  const reviewKind = parseAdminReviewKind(sp.reviewKind);
  const partnerTab = String(sp.partnerTab || "").trim().toLowerCase();
  if (section === "directory" && partnerTab.split(",").map((part) => part.trim()).includes("tour")) {
    redirect(`${ADMIN_BASE}/partners?section=tours`);
  }
  if (partnerTab.split(",").map((part) => part.trim()).includes("customers")) {
    redirect(`${ADMIN_BASE}/partners?section=customers`);
  }

  if (section === "customers") {
    const bookingCustomers = await loadBookingCustomers();
    return (
      <div className="mx-auto max-w-7xl px-4 py-10">
        <h1 className="mb-2 text-3xl font-extrabold text-[#0b1f4b]">{t.pages.partners.title}</h1>
        <AdminPartnersSectionTabs section="customers" />
        {(bookingCustomers.dbOffline || bookingCustomers.queryError) && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <p className="font-semibold">
              {bookingCustomers.dbOffline
                ? "Booking customers could not be loaded from the online database"
                : "Could not load booking customers"}
            </p>
            {bookingCustomers.queryError ? (
              <p className="mt-1 leading-relaxed">{bookingCustomers.queryError}</p>
            ) : null}
          </div>
        )}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <BookingCustomersPanel customers={bookingCustomers.customers} />
        </section>
      </div>
    );
  }

  if (section === "business") {
    return (
      <Suspense
        fallback={
          <RacInlineLoader label={t.common.loading} className="min-h-[50dvh]" />
        }
      >
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h1 className="mb-2 text-3xl font-extrabold text-[#0b1f4b]">{t.pages.partners.title}</h1>
          <AdminPartnersSectionTabs section="business" />
          <AdminPageHeading
            page="businessPartners"
            className="mb-6"
            titleClassName="mb-2 text-2xl font-extrabold"
            bodyClassName="text-sm text-slate-600"
          />
          <Suspense fallback={<AdminLoading />}>
            <BusinessPartnersShell />
          </Suspense>
        </div>
      </Suspense>
    );
  }

  if (section === "reviews") {
    const carReviews = reviewKind === "cars" ? await loadAdminCarReviews() : null;
    const tourReviews =
      reviewKind === "tours"
        ? await (async () => {
            const tours = await listCatalogTours();
            return loadAdminTourReviews(tours.map((tour) => ({ slug: tour.slug, title: tour.title })));
          })()
        : null;
    const pendingReviewsCount = carReviews
      ? carReviews.reviews.filter((r) => r.status === "PENDING").length
      : 0;

    return (
      <div className="mx-auto max-w-6xl px-4 py-10">
        <h1 className="mb-2 text-3xl font-extrabold text-[#0b1f4b]">{t.pages.partners.title}</h1>
        <AdminPartnersSectionTabs
          section="reviews"
          reviewKind={reviewKind}
          reviewsBadge={pendingReviewsCount}
        />
        <AdminReviewKindTabs kind={reviewKind} />
        {reviewKind === "tours" && tourReviews ? (
          <TourReviewsManager initial={tourReviews} embedded />
        ) : (
          <AdminCarReviewsPanel
            reviews={carReviews?.reviews ?? []}
            reviewsError={carReviews?.queryError ?? ""}
            reviewsDbOffline={Boolean(carReviews?.dbOffline)}
          />
        )}
      </div>
    );
  }

  const [partnerRows, partnerMailFrom] = await Promise.all([
    loadAdminPartnerRows(),
    readPartnerMailFrom().catch(() => ""),
  ]);
  const partners = filterDirectoryPartners(partnerRows.partners);
  const tourDirectory = section === "tours";
  // Car partners and tour partners never share a list or a country chip.
  const visiblePartners = tourDirectory
    ? partners.filter((partner) => (partner.businessSectors || []).includes("tour"))
    : partners.filter((partner) => {
        const sectors = partner.businessSectors || [];
        return sectors.length === 0 || sectors.includes("fleet");
      });
  const listPartners = tourDirectory
    ? await withFleetLinks(visiblePartners, partnerRows.partners)
    : visiblePartners;
  const countryStatRows = visiblePartners.map((partner) => ({
    status: partner.status,
    countryIso2s: partner.countryIso2s,
    carCount: tourDirectory ? Number(partner.tourCount) || 0 : partner.carCount,
  }));

  return (
    <Suspense
      fallback={
        <RacInlineLoader label={t.common.loading} className="min-h-[50dvh]" />
      }
    >
      <div className="mx-auto max-w-7xl px-4 py-10">
        <h1 className="mb-2 text-3xl font-extrabold text-[#0b1f4b]">{t.pages.partners.title}</h1>
        <AdminPartnersSectionTabs section={tourDirectory ? "tours" : "directory"} />
        <PartnerCountryStats
          stats={partnerCountryStats(countryStatRows)}
          hint={
            tourDirectory
              ? uiText(locale, "Tour partners / uploaded tours", "ტურ პარტნიორები / ატვირთული ტურები", "Тур-партнёры / загруженные туры")
              : uiText(locale, "Partners / uploaded listings", "პარტნიორები / ატვირთული განცხადებები", "Партнёры / загруженные объявления")
          }
        />
        {tourDirectory ? null : <PartnerMailFromPanel initialFromEmail={partnerMailFrom} />}
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          {(partnerRows.dbOffline || partnerRows.queryError) && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">
                {partnerRows.dbOffline
                  ? "Partner list could not be loaded from the online database"
                  : "Could not load partners"}
              </p>
              {partnerRows.queryError ? (
                <p className="mt-1 leading-relaxed">{partnerRows.queryError}</p>
              ) : null}
            </div>
          )}
          <PartnersManager
            initialPartners={listPartners}
            mode="directory"
            tourDirectory={tourDirectory}
          />
        </section>
      </div>
    </Suspense>
  );
}
