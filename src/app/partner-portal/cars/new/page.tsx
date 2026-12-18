import { PartnerCreateCarForm } from "@/components/partner/partner-create-car-form";
import { requirePartner } from "@/lib/auth/guards";
import { loadPartnerCarFormInitial } from "@/lib/server/partner-car-form-initial";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";

export default async function NewCarPage({
  searchParams,
}: {
  searchParams: Promise<{ clone?: string }>;
}) {
  const session = await requirePartner();
  const { clone } = await searchParams;
  const cloneFromId = String(clone || "").trim();
  const {
    initialDeliveryCatalog,
    initialExtrasCatalog,
    initialExtraPrefs,
    initialTariffs,
    initialMinRentalDays,
    initialCategories,
    initialPrimarySector,
    initialPricingCurrency,
  } = await loadPartnerCarFormInitial(session.user);
  const listingSector = initialPrimarySector ?? (await readPartnerPrimarySector());

  return (
    <PartnerCreateCarForm
      listingSector={listingSector}
      initialDeliveryCatalog={initialDeliveryCatalog}
      initialExtrasCatalog={initialExtrasCatalog}
      initialExtraPrefs={initialExtraPrefs}
      initialTariffs={initialTariffs}
      initialMinRentalDays={initialMinRentalDays}
      initialCategories={initialCategories}
      partnerPricingCurrency={listingSector === "tour" ? initialPricingCurrency ?? null : null}
      cloneFromId={cloneFromId || undefined}
    />
  );
}
