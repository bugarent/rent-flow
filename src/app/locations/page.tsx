import type { Metadata } from "next";
import { listSearchableDeliveryLocations } from "@/lib/server/delivery-locations";
import { groupActiveLocationsByCountry } from "@/lib/locations/group-active-countries";
import { LocationsBrowser } from "@/components/locations/locations-browser";
import { PopularDestinations } from "@/components/seo/popular-destinations";
import { readPreferences } from "@/lib/server/preferences";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { getPageSeo } from "@/lib/seo/pages";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  const page = getPageSeo("locations", locale);
  return buildPageMetadata({
    title: page.title,
    description: page.description,
    path: "/locations",
    locale,
    keywords: page.keywords,
  });
}

export default async function LocationsPage() {
  const [{ locale }, active] = await Promise.all([readPreferences(), listSearchableDeliveryLocations()]);
  const countries = groupActiveLocationsByCountry(active);

  return (
    <>
      <LocationsBrowser countries={countries} />
      <div className="bg-[#071536]">
        <PopularDestinations locale={locale} variant="footer" limit={36} />
      </div>
    </>
  );
}
