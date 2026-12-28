import { redirect } from "next/navigation";
import { requirePartner } from "@/lib/auth/guards";
import { TourListingEditor } from "@/components/partner/tour-listing-editor";
import { emptyDedicatedTour } from "@/lib/tours/dedicated-catalog";
import { readPartnerLocale } from "@/lib/server/partner-preferences";
import { readActiveCabinetSector } from "@/lib/server/active-cabinet-sector";
import { localizeEmptyTour } from "@/lib/tours/localize-empty-tour";
import { readPartnerOperatingIso2s } from "@/lib/server/tour-operating-countries";
import { tourLocationsForCountries } from "@/lib/tours/tour-location-options";
import { PARTNER_BASE } from "@/lib/routes";

export default async function NewTourPage() {
  const session = await requirePartner();
  const sector = await readActiveCabinetSector(session.user.id, session.user.email);
  if (sector && sector !== "tour") redirect(`${PARTNER_BASE}/cars/new`);
  const locations = tourLocationsForCountries(await readPartnerOperatingIso2s());
  const loc = locations.find((item) => item.id === "tbilisi") ?? locations[0];
  const locale = await readPartnerLocale();
  const initial = localizeEmptyTour(
    emptyDedicatedTour(loc?.id && locations.some((item) => item.id === loc.id) ? loc.id : "tbilisi"),
    locale,
  );
  const seeded = loc
    ? { ...initial, locationId: loc.id, locationName: loc.city, countryName: loc.country, countryIso2: loc.countryIso2 }
    : initial;
  return <TourListingEditor initial={seeded} locations={locations} />;
}
