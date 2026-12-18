import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { TourListingEditor } from "@/components/partner/tour-listing-editor";
import { emptyDedicatedTour } from "@/lib/tours/dedicated-catalog";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { PARTNER_BASE } from "@/lib/routes";

export default async function NewTourPage() {
  await requirePartner();
  const sector = await readPartnerPrimarySector();
  if (sector && sector !== "tour") redirect(`${PARTNER_BASE}/cars/new`);
  return <TourListingEditor initial={emptyDedicatedTour()} />;
}
