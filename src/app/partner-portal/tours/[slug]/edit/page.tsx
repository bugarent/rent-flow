import { notFound, redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { TourListingEditor } from "@/components/partner/tour-listing-editor";
import { getCatalogTour } from "@/lib/server/tour-listings-store";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { PARTNER_BASE } from "@/lib/routes";

export default async function EditTourPage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePartner();
  const sector = await readPartnerPrimarySector();
  if (sector && sector !== "tour") redirect(PARTNER_BASE);
  const { slug } = await params;
  const tour = await getCatalogTour(slug);
  if (!tour) notFound();
  return <TourListingEditor initial={tour} />;
}
