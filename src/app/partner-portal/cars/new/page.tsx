import { redirect } from "next/navigation";
import { PartnerCreateCarForm } from "@/components/partner/partner-create-car-form";
import { PARTNER_BASE } from "@/lib/routes";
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
  } = await loadPartnerCarFormInitial(session.user);
  const listingSector = initialPrimarySector ?? (await readPartnerPrimarySector());
  if (listingSector === "tour" && !cloneFromId) redirect(`${PARTNER_BASE}/tours/new`);

  return (
    <PartnerCreateCarForm
      listingSector={listingSector}
      initialDeliveryCatalog={initialDeliveryCatalog}
      initialExtrasCatalog={initialExtrasCatalog}
      initialExtraPrefs={initialExtraPrefs}
      initialTariffs={initialTariffs}
      initialMinRentalDays={initialMinRentalDays}
      initialCategories={initialCategories}
      cloneFromId={cloneFromId || undefined}
    />
  );
}
