import { after } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import {
  ensureHomepageDefaults,
  getHomepageAirports,
  getHomepageCategories,
  getPopularAirportsLayoutSetting,
} from "@/lib/server/homepage";
import { getHomepageInfoContent } from "@/lib/server/homepage-info-blocks-store";
import { getHomepageGoogleReviewsConfig } from "@/lib/server/homepage-google-reviews-store";
import { getCustomBookingChannelsConfig } from "@/lib/server/custom-booking-channels-store";
import { getFooterContactConfig } from "@/lib/server/footer-contact-store";
import { getLegalPagesConfig } from "@/lib/server/legal-pages-store";
import { listDeliveryLocations } from "@/lib/server/delivery-locations";
import {
  countPartnersDeliveringByPlace,
  syncListedPartnerDeliveryLocations,
} from "@/lib/server/partner-search-coverage";
import {
  botsForAdminUi,
  getTelegramLiveBotsConfig,
} from "@/lib/server/telegram-live-bots-store";
import { HomepageContentManager } from "@/components/admin/homepage-content-manager";
import { HomepageInfoBlocksManager } from "@/components/admin/homepage-info-blocks-manager";
import { HomepageGoogleReviewsManager } from "@/components/admin/homepage-google-reviews-manager";
import { FooterContactManager } from "@/components/admin/footer-contact-manager";
import { LegalPagesManager } from "@/components/admin/legal-pages-manager";
import { CustomBookingChannelsManager } from "@/components/admin/custom-booking-channels-manager";
import { TelegramLiveBotsManager } from "@/components/admin/telegram-live-bots-manager";
import { BookingMailManager } from "@/components/admin/booking-mail-manager";
import { readBookingMailConfig } from "@/lib/server/booking-mail-from";
import { LiveChatTelegramBotManager } from "@/components/admin/live-chat-telegram-bot-manager";
import {
  getLiveChatTelegramBot,
  liveChatBotForAdminUi,
} from "@/lib/server/live-chat-telegram-bot-store";
import { HomepageSearchCountries } from "@/components/admin/homepage-search-countries";
import { HomepageCountryCoversManager } from "@/components/admin/homepage-country-covers-manager";
import { getUploadedCountryCovers } from "@/lib/server/country-covers-store";
import { AdminPageHeading, AdminSearchCountriesHeading } from "@/components/admin/admin-page-heading";
import { HomepageTourCoversAccordion } from "@/components/admin/homepage-tour-covers-accordion";
import { listTourCoverPlaces } from "@/lib/server/tour-place-covers-store";

export default async function AdminOperationsHomePage({
  searchParams,
}: {
  searchParams: Promise<{ section?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const openTourCovers = String(sp.section || "").trim().toLowerCase() === "tour-covers";
  after(() => {
    ensureHomepageDefaults().catch(() => undefined);
    syncListedPartnerDeliveryLocations().catch((error) =>
      console.warn("[admin homepage] sync partner delivery locations", error),
    );
  });
  const [
    categories,
    airports,
    airportsLayout,
    infoContent,
    googleReviews,
    bookingChannels,
    telegramLiveBots,
    bookingMail,
    liveChatBot,
    footerContact,
    legalPages,
    searchLocations,
    deliveryCounts,
    countryCovers,
    tourCoverPlaces,
  ] = await Promise.all([
    getHomepageCategories(),
    getHomepageAirports(),
    getPopularAirportsLayoutSetting(),
    getHomepageInfoContent(),
    getHomepageGoogleReviewsConfig(),
    getCustomBookingChannelsConfig(),
    getTelegramLiveBotsConfig().then(botsForAdminUi),
    readBookingMailConfig(),
    getLiveChatTelegramBot().then(liveChatBotForAdminUi),
    getFooterContactConfig(),
    getLegalPagesConfig(),
    listDeliveryLocations(),
    countPartnersDeliveringByPlace().catch((error) => {
      console.warn("[admin homepage] delivery counts", error);
      return {} as Record<string, number>;
    }),
    getUploadedCountryCovers(),
    listTourCoverPlaces().catch((error) => {
      console.warn("[admin homepage] tour covers", error);
      return [];
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl px-3 py-5 sm:px-4 sm:py-6">
      <AdminPageHeading page="homepage" />

      <div className="columns-1 gap-3 md:columns-2 xl:columns-3 [&>div]:mb-3 [&>div]:min-w-0 [&>div]:break-inside-avoid">
        <div>
          <TelegramLiveBotsManager initial={telegramLiveBots} />
        </div>
        <div>
          <HomepageGoogleReviewsManager initial={googleReviews} />
        </div>
        <div>
          <FooterContactManager initial={footerContact} />
        </div>
        <div>
          <BookingMailManager
            initialFromEmail={bookingMail.fromEmail}
            initialSmtpHost={bookingMail.smtpHost}
            initialSmtpPort={bookingMail.smtpPort}
            initialSmtpUser={bookingMail.smtpUser}
            smtpPassSet={Boolean(bookingMail.smtpPass)}
          />
        </div>
        <div>
          <LiveChatTelegramBotManager initial={liveChatBot} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        <div className="min-w-0">
          <LegalPagesManager initial={legalPages} />
        </div>
        <div className="min-w-0">
          <CustomBookingChannelsManager initial={bookingChannels} />
        </div>
        <div className="min-w-0">
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <AdminSearchCountriesHeading />
            <HomepageSearchCountries
              initialLocations={searchLocations}
              deliveryCounts={deliveryCounts}
              compact
            />
          </section>
        </div>
        <div className="min-w-0">
          <HomepageCountryCoversManager initialUploaded={countryCovers} locations={searchLocations} />
        </div>
        <div className="min-w-0">
          <HomepageTourCoversAccordion places={tourCoverPlaces} defaultOpen={openTourCovers} />
        </div>
        <div className="min-w-0">
          <HomepageInfoBlocksManager initial={infoContent} />
        </div>
        <div className="min-w-0">
          <HomepageContentManager
            initialCategories={categories}
            initialAirports={airports}
            initialAirportsLayout={airportsLayout}
          />
        </div>
      </div>
    </div>
  );
}
