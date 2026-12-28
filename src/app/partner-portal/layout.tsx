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
import { resolveActivePartner, resolveRootPartner } from "@/lib/server/active-partner";
import { readPartnerEnteredMoney } from "@/lib/server/partner-entered-money-store";
import type { EnteredMoneyMap } from "@/lib/partners/entered-money";
import { loadCabinetSwitchSeed, readRememberedCabinetSwitch } from "@/lib/server/cabinet-switch-seed";
import type { CabinetSwitchChrome, CabinetSwitchSeed } from "@/lib/partners/cabinet-switch-seed";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true, noarchive: true },
};

type PartnerCabinetSeed = {
  pricingCurrency: PartnerPricingCurrency;
  primarySector: PartnerBusinessSector | null;
};

async function readPartnerCabinetSeed(
  onActive?: (switches: Promise<CabinetSwitchSeed | null>) => void,
): Promise<PartnerCabinetSeed> {
  try {
    const session = await getPartnerSession();
    if (!session?.user) {
      return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: "fleet" };
    }
    const active = await resolveActivePartner(session.user.id, session.user.email);
    if (!active?.id) {
      return { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: "fleet" };
    }
    onActive?.(loadCabinetSwitchSeed(session.user.id, session.user.email, active).catch(() => null));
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

async function readEnteredMoney(): Promise<EnteredMoneyMap | null> {
  try {
    const session = await getPartnerSession();
    if (!session?.user) return {};
    const root = await resolveRootPartner(session.user.id, session.user.email);
    return await readPartnerEnteredMoney(root?.id || session.user.id);
  } catch {
    return null;
  }
}

export default async function PartnerPortalLayout({ children }: { children: React.ReactNode }) {
  // A cold database must not hold every cabinet page; the cookie currency needs no query at all.
  const cookieCurrency = await readPartnerDisplayCurrency("" as PartnerPricingCurrency);
  const rememberedSwitches = await readRememberedCabinetSwitch();
  let startSwitches: (next: Promise<CabinetSwitchSeed | null>) => void = () => {};
  const switchesPromise = new Promise<CabinetSwitchSeed | null>((resolve) => {
    startSwitches = (next) => resolve(next);
  });
  const seedPromise = readPartnerCabinetSeed(startSwitches);
  void seedPromise.finally(() => startSwitches(Promise.resolve(null)));
  const enteredPromise = softTimeout<EnteredMoneyMap | null>(readEnteredMoney(), null, 1500);
  const [locale, fxRates, seed, rememberedSector, freshSwitches] = await Promise.all([
    readPartnerLocale(),
    softTimeout(cachedFxRates(), defaultFxRates(), 300),
    // null sector on timeout — the remembered cookie fills in below.
    softTimeout(
      seedPromise,
      { pricingCurrency: DEFAULT_PARTNER_PRICING_CURRENCY, primarySector: null },
      800,
    ),
    readPartnerPrimarySector(),
    softTimeout(switchesPromise, null, rememberedSwitches.seed ? 400 : 1200),
  ]);
  const cabinetSwitches: CabinetSwitchChrome = {
    scope: rememberedSwitches.scope,
    seed: freshSwitches ?? rememberedSwitches.seed,
    fresh: Boolean(freshSwitches),
    pending: freshSwitches ? null : switchesPromise,
  };
  const pricingCurrency = cookieCurrency || seed.pricingCurrency;
  const primarySector = seed.primarySector ?? rememberedSector;

  return (
    <PortalSessionProvider portal="partner">
      <PartnerLocaleProvider initialLocale={locale}>
        <PartnerMoneyProvider initialCurrency={pricingCurrency} fxRates={fxRates} enteredMoney={await enteredPromise}>
          <PartnerPortalShell initialPrimarySector={primarySector} cabinetSwitches={cabinetSwitches}>
            {children}
          </PartnerPortalShell>
        </PartnerMoneyProvider>
      </PartnerLocaleProvider>
    </PortalSessionProvider>
  );
}
