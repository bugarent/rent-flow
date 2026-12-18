import type { DeliveryLocationView } from "@/lib/delivery/pricing";
import { isCrossBorderExtra } from "@/lib/extras/cross-border";
import { isMandatoryExtra, type ExtraServicePricing } from "@/lib/extras/pricing";
import { withTplPartnerChoice } from "@/lib/extras/tpl-partner-choice";
import { partnerStatusLocked } from "@/lib/extras/partner-service-choice";
import { partnerMayToggleTpl } from "@/lib/server/tpl-partner-choice-store";
import { LOCAL_PARTNER_ID, loadLocalPartner } from "@/lib/auth/local-partner-store";
import { prisma } from "@/lib/prisma";
import { listExtraServices } from "@/lib/server/extras-store";
import { scopeExtrasToPartner } from "@/lib/server/extras/partner-country-scope";
import { readPartnerExtraPrefs } from "@/lib/server/partner-extras-prefs-store";
import { listPartnerCarsForExtras } from "@/lib/server/partner-extras-fleet";
import { partnerCabinetDefaults, partnerServiceAdded } from "@/lib/extras/partner-service-choice";
import type { CarFormExtraPref } from "@/components/partner/partner-extras-fields";
import {
  readCompanySettingsFile,
  resolveCompanySettings,
} from "@/lib/server/partner-company-settings-store";
import { loadPartnerDeliveryCatalog } from "@/lib/server/partner-delivery-catalog";
import type { PartnerPricingCurrency, TariffInterval } from "@/lib/partners/company-settings";
import {
  primaryBusinessSector,
  type PartnerBusinessSector,
} from "@/lib/partners/business-sectors";
import {
  listPartnerCarCategoryOptions,
  type PartnerCarCategoryOption,
} from "@/lib/server/partner-car-categories";

type SessionUser = { id: string; email?: string | null };

async function resolvePartner(user: SessionUser) {
  try {
    const { resolveActivePartner } = await import("@/lib/server/active-partner");
    const active = await resolveActivePartner(user.id, user.email);
    if (active?.id) {
      const row = await prisma.partner.findUnique({ where: { id: active.id } });
      if (row?.id) return { partnerId: row.id, row };
      return { partnerId: active.id, row: null };
    }
  } catch {
    /* fall through */
  }
  try {
    const row = await prisma.partner.findUnique({ where: { userId: user.id } });
    if (row?.id) return { partnerId: row.id, row };
  } catch {
    /* DB offline — fall back to file stores */
  }
  const local = loadLocalPartner();
  const email = user.email?.toLowerCase();
  if (
    user.id === LOCAL_PARTNER_ID ||
    local?.id === user.id ||
    (email && local?.email && email === local.email.toLowerCase())
  ) {
    return { partnerId: LOCAL_PARTNER_ID, row: null };
  }
  return { partnerId: user.id || LOCAL_PARTNER_ID, row: null };
}

/** Server-side data so the partner car form renders locations/extras/tariff ranges on first paint. */
export async function loadPartnerCarFormInitial(user: SessionUser): Promise<{
  initialDeliveryCatalog: DeliveryLocationView[];
  initialExtrasCatalog: ExtraServicePricing[];
  /** Cabinet state of each service in `initialExtrasCatalog`; present only when the partner's list loaded. */
  initialExtraPrefs?: CarFormExtraPref[];
  initialTariffs?: TariffInterval[];
  initialMinRentalDays?: 1 | 2;
  initialCategories: PartnerCarCategoryOption[];
  initialPrimarySector: PartnerBusinessSector | null;
  /** Currency chosen on the personal page. Tour prices are entered in this currency. */
  initialPricingCurrency?: PartnerPricingCurrency;
}> {
  const categoriesPromise = listPartnerCarCategoryOptions();
  try {
    const { partnerId, row } = await resolvePartner(user);
    const company = await (row
      ? resolveCompanySettings(row)
      : readCompanySettingsFile(partnerId)
    ).catch(() => null);
    const [delivery, extras, prefs, initialCategories, fleet] = await Promise.all([
      loadPartnerDeliveryCatalog(partnerId, company?.deliveryLocationIds || []),
      listExtraServices({ activeOnly: true }),
      readPartnerExtraPrefs(partnerId),
      categoriesPromise,
      listPartnerCarsForExtras({ user }, partnerId).catch(() => null),
    ]);
    const canToggleTpl = await partnerMayToggleTpl(
      partnerId,
      company?.deliveryCountryIso2s?.length ? company.deliveryCountryIso2s : undefined,
    );
    const catalog = withTplPartnerChoice(extras, canToggleTpl);
    const prefById = new Map(prefs.map((p) => [p.extraServiceId, p]));
    const prefBySlug = new Map<string, (typeof prefs)[number]>();
    for (const pref of prefs) {
      const slug = catalog.find((s) => s.id === pref.extraServiceId)?.slug;
      if (slug && !prefBySlug.has(slug)) prefBySlug.set(slug, pref);
    }
    const prefFor = (service: (typeof catalog)[number]) =>
      prefById.get(service.id) || prefBySlug.get(service.slug);
    const offered = catalog.filter((service) => {
      if (partnerStatusLocked(service)) return true;
      const pref = prefFor(service);
      if (isCrossBorderExtra(service)) return Boolean(pref?.enabled || pref?.forbidden);
      if (!fleet) return true;
      if (!partnerServiceAdded(service, pref, fleet.usedOnCar(service))) return false;
      // Cabinet Off stays off listing forms (partner + admin); customer hydrate drops it too.
      if (pref && !pref.forbidden && pref.enabled === false) return false;
      return true;
    });
    const initialExtrasCatalog = await scopeExtrasToPartner(
      offered,
      partnerId,
      company?.deliveryCountryIso2s,
    );
    const initialExtraPrefs: CarFormExtraPref[] | undefined = fleet
      ? initialExtrasCatalog.map((service) => {
          const pref = prefFor(service);
          return {
            service: { id: service.id, slug: service.slug },
            ...partnerCabinetDefaults(service, pref, fleet.usedOnCar(service)),
            ...(pref?.carIds ? { carIds: pref.carIds } : {}),
          };
        })
      : undefined;
    return {
      initialDeliveryCatalog: delivery,
      initialExtrasCatalog,
      initialExtraPrefs,
      initialTariffs: company?.tariffs?.length ? company.tariffs : undefined,
      initialMinRentalDays: company?.minRentalDays === 2 ? 2 : 1,
      initialCategories,
      initialPrimarySector: company ? primaryBusinessSector(company.businessSectors) : null,
      initialPricingCurrency: company?.pricingCurrency,
    };
  } catch {
    const initialCategories = await categoriesPromise;
    try {
      const extras = await listExtraServices({ activeOnly: true });
      return {
        initialDeliveryCatalog: [],
        initialExtrasCatalog: extras.filter((s) => isMandatoryExtra(s)),
        initialCategories,
        initialPrimarySector: null,
      };
    } catch {
      return {
        initialDeliveryCatalog: [],
        initialExtrasCatalog: [],
        initialCategories,
        initialPrimarySector: null,
      };
    }
  }
}
