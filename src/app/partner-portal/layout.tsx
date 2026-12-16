import type { Metadata } from "next";
import { PartnerPortalShell } from "@/components/partner/portal-shell";
import { PortalSessionProvider } from "@/components/auth/portal-session-provider";
import { PartnerLocaleProvider } from "@/components/providers/partner-locale-context";
import { PartnerMoneyProvider } from "@/components/providers/partner-money-context";
import {
  readPartnerDisplayCurrency,
  readPartnerLocale,
  readPartnerPrimarySector,
} from "@/lib/server/partner-preferences";
import { defaultFxRates } from "@/lib/server/preferences";
import { cachedFxRates } from "@/lib/server/public-page-data";
import { softTimeout } from "@/lib/server/soft-timeout";
import {
  DEFAULT_PARTNER_PRICING_CURRENCY,
  type PartnerPricingCurrency,
} from "@/lib/partners/company-settings";
import { getPartnerSession } from "@/lib/auth/sessions";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { prisma } from "@/lib/prisma";
import {
  primaryBusinessSector,
  type PartnerBusinessSector,
} from "@/lib/partners/business-sectors";
import { resolveActivePartner } from "@/lib/server/active-partner";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, noarchive: true },
};

type PartnerCabinetSeed = {
  pricingCurrency: PartnerPricingCurrency;
  primarySector: PartnerBusinessSector | null;
};

async function readPartnerCabinetSeed(): Promise<PartnerCabinetSeed> {
  try {
    const session = await getPartnerSession();
    if (!session?.user) {
      return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: "fleet" };
    }
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (!active?.id) {
      return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: "fleet" };
    }
    const partner = await prisma.partner.findUnique({ where: { id: active.id } });
    if (!partner) {
      return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: "fleet" };
    }
    const settings = await resolveCompanySettings(partner);
    return {
      pricingCurrency: settings.pricingCurrency || DEFAULT_PARTNER_PRICING_CURRENCY,
      primarySector: primaryBusinessSector(settings.businessSectors),
    };
  } catch {
    return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: null };
  }
}

export default async function PartnerPortalLayout({ children }: { children: React.ReactNode }) {
  // A cold database must not hold every cabinet page; the cookie currency needs no query at all.
  const cookieCurrency = await readPartnerDisplayCurrency("" as PartnerPricingCurrency);
  const [locale, fxRates, seed, rememberedSector] = await Promise.all([
    readPartnerLocale(),
    softTimeout(cachedFxRates(), defaultFxRates(), 300),
    // null sector on timeout — the remembered cookie fills in below.
    softTimeout(
      readPartnerCabinetSeed(),
      { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: null },
      800,
    ),
    readPartnerPrimarySector(),
  ]);
  const pricingCurrency = cookieCurrency || seed.pricingCurrency;
  const primarySector = seed.primarySector ?? rememberedSector;

  return (
    <PortalSessionProvider portal="partner">
      <PartnerLocaleProvider initialLocale={locale}>
        <PartnerMoneyProvider initialCurrency={pricingCurrency} fxRates={fxRates}>
          <PartnerPortalShell initialPrimarySector={primarySector}>{children}</PartnerPortalShell>
        </PartnerMoneyProvider>
      </PartnerLocaleProvider>
    </PortalSessionProvider>
  );
}
