import { notFound, redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { TourListingEditor } from "@/components/partner/tour-listing-editor";
import { getPartnerCabinetTour } from "@/lib/server/tour-listings-store";
import { resolveActivePartner } from "@/lib/server/active-partner";
import { prisma } from "@/lib/prisma";
import { resolveCompanySettings } from "@/lib/server/partner-company-settings-store";
import { formatTourCode } from "@/lib/ids";
import { readPartnerPrimarySector } from "@/lib/server/partner-preferences";
import { readPartnerOperatingIso2s } from "@/lib/server/tour-operating-countries";
import { tourLocationsForCountries, withCurrentTourLocation } from "@/lib/tours/tour-location-options";
import { PARTNER_BASE } from "@/lib/routes";

export default async function EditTourPage({ params }: { params: Promise<{ slug: string }> }) {
  const session = await requirePartner();
  const sector = await readPartnerPrimarySector();
  if (sector && sector !== "tour") redirect(PARTNER_BASE);
  const { slug } = await params;
  const active = await resolveActivePartner(session.user.id, session.user.email);
  if (!active?.id) notFound();
  const partner = await prisma.partner.findUnique({ where: { id: active.id } });
  if (!partner) notFound();
  const settings = await resolveCompanySettings(partner);
  const partnerCode = formatTourCode(settings.tourSequentialNumber) || partner.id;
  const tour = await getPartnerCabinetTour(slug, partner.id, partnerCode);
  if (!tour) notFound();
  const locations = withCurrentTourLocation(tourLocationsForCountries(await readPartnerOperatingIso2s()), tour);
  return <TourListingEditor initial={tour} locations={locations} />;
}
