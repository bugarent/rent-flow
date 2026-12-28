import { requirePartner } from "@/lib/auth/guards";
import { prisma } from "@/lib/prisma";
import { PartnerPersonalInfoForm } from "@/components/partner/partner-personal-info-form";
import { defaultCompanySettings } from "@/lib/partners/company-settings";
import { resolveCompanySettings, readCompanySettingsFile } from "@/lib/server/partner-company-settings-store";
import { resolvePartnerSeasonalPricing } from "@/lib/server/partner-seasonal-pricing-store";
import {
  resolveProfileModeration,
  readProfileModerationFile,
} from "@/lib/server/partner-profile-moderation-store";
import { canEditDeliveryCountries } from "@/lib/partners/profile-moderation";
import { listPartnerOperatingCountries } from "@/lib/server/partner-operating-countries";
import { getFxRates, defaultFxRates } from "@/lib/server/preferences";
import { formatPartnerCode, formatTourCode } from "@/lib/ids";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { ensurePartnerSequentialNumber } from "@/lib/sequential-ids";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { resolveActivePartner, resolveRootPartner } from "@/lib/server/active-partner";
import { loadTourOfferSeed } from "@/lib/server/tour-offer-state";
import { TourOfferSeedProvider } from "@/components/partner/tour-offer-seed-context";

export default async function PartnerPersonalInfoPage() {
  const session = await requirePartner();
  let settings = defaultCompanySettings({
    companyName: "",
    email: session.user.email ?? "",
    phone: "",
  });
  let countriesEditable = true;
  let countriesEditUnlockUntil: string | null = null;
  let partnerStatus = "PENDING";
  let pendingRemoderation = false;
  let partnerCode: string | null = null;
  let lastAdminNote: string | null = null;
  let catalogCountries: Array<{ iso2: string; name: string; hoverRegion: "Europe" | "Asia" }> = [];
  let fxRates = defaultFxRates();

  const rootPromise = resolveRootPartner(session.user.id, session.user.email).catch(() => null);
  // Loaded with the page so the tour offer switch renders on first paint.
  const tourOfferPromise = rootPromise
    .then((root) => (root ? loadTourOfferSeed(root.id) : null))
    .catch(() => null);
  const [fxResult, countriesResult, rootRef, activeRef] = await Promise.all([
    getFxRates().catch(() => defaultFxRates()),
    listPartnerOperatingCountries().catch(
      () => [] as Array<{ iso2: string; name: string; hoverRegion: "Europe" | "Asia" }>,
    ),
    rootPromise,
    resolveActivePartner(session.user.id, session.user.email).catch(() => null),
  ]);
  fxRates = fxResult;
  catalogCountries = countriesResult;

  const rootId = rootRef?.id || null;
  const activeId = activeRef?.id || rootId;
  const partner =
    activeId
      ? await prisma.partner.findUnique({ where: { id: activeId } }).catch(() => null)
      : null;
  const rootPartner =
    rootId && rootId !== activeId
      ? await prisma.partner.findUnique({ where: { id: rootId } }).catch(() => null)
      : partner && !partner.parentPartnerId
        ? partner
        : rootId
          ? await prisma.partner.findUnique({ where: { id: rootId } }).catch(() => null)
          : null;

  let loaded = false;
  try {
    if (partner) {
      loaded = true;
      partnerStatus = partner.status;
      // One PRT for all country cabinets — always the parent login’s code.
      const codeSource = rootPartner || partner;
      partnerCode = formatPartnerCode(codeSource.sequentialNumber);
      if (!partnerCode && codeSource.id) {
        try {
          const seq = await ensurePartnerSequentialNumber(codeSource.id);
          partnerCode = formatPartnerCode(seq ?? codeSource.sequentialNumber);
        } catch {
          partnerCode = null;
        }
      }
      const [resolvedSettings, moderation, seasonal] = await Promise.all([
        resolveCompanySettings(partner),
        resolveProfileModeration(partner as { id: string; profileModeration?: unknown }),
        resolvePartnerSeasonalPricing(partner).catch(() => null),
      ]);
      const { overlayRootPersonalInfo } = await import("@/lib/server/sync-shared-personal-info");
      settings = await overlayRootPersonalInfo(partner, resolvedSettings);
      countriesEditable = canEditDeliveryCountries({
        status: partner.status,
        approvedAt: partner.approvedAt,
        moderation,
      });
      countriesEditUnlockUntil = moderation.countriesEditUnlockUntil;
      pendingRemoderation = partner.status === "PENDING_REMODERATION";
      lastAdminNote = moderation.lastAdminNote;
      if (seasonal && (seasonal.enabled || seasonal.seasons.length)) {
        settings = {
          ...settings,
          seasonalPricing: seasonal,
        };
      }
    }
  } catch {
    /* offline defaults */
  }

  if (!loaded && (session.user.id === LOCAL_PARTNER_ID || loadLocalPartner()?.id === session.user.id)) {
    const partnerId = LOCAL_PARTNER_ID;
    const local = loadLocalPartner();
    const fileSettings = await readCompanySettingsFile(partnerId);
    if (fileSettings) settings = fileSettings;
    else if (local) {
      settings = defaultCompanySettings({
        companyName: local.companyName,
        email: local.email,
        phone: "",
      });
    }
    const moderation = await readProfileModerationFile(partnerId);
    pendingRemoderation = moderation.pendingChanges.length > 0;
    lastAdminNote = moderation.lastAdminNote;
    partnerStatus = pendingRemoderation ? "PENDING_REMODERATION" : "APPROVED";
    countriesEditable = canEditDeliveryCountries({
      status: partnerStatus,
      approvedAt: new Date(),
      moderation,
    });
    countriesEditUnlockUntil = moderation.countriesEditUnlockUntil;
    partnerCode = partnerCode || formatPartnerCode(
      (await (await import("@/lib/server/ensure-file-partner-code")).ensureFilePartnerSequentialNumber({
        partnerId,
        email: settings.email || local?.email || session.user.email,
      })) ?? null,
    );
  }

  if (primaryBusinessSector(settings.businessSectors) === "tour") {
    partnerCode = formatTourCode(settings.tourSequentialNumber);
  }

  const tourOffer = await tourOfferPromise;

  return (
    <TourOfferSeedProvider seed={tourOffer}>
      <PartnerPersonalInfoForm
        initial={settings}
        catalogCountries={catalogCountries}
        countriesEditable={countriesEditable}
        countriesEditUnlockUntil={countriesEditUnlockUntil}
        partnerStatus={partnerStatus}
        pendingRemoderation={pendingRemoderation}
        partnerCode={partnerCode}
        fxRates={fxRates}
        lastAdminNote={lastAdminNote}
      />
    </TourOfferSeedProvider>
  );
}
