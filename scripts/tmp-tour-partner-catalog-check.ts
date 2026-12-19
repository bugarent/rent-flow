import { prisma } from "../src/lib/prisma";
import { getCatalogTour, listPartnerCabinetTours } from "../src/lib/server/tour-listings-store";
import { loadToursCatalog, clearToursPageCache } from "../src/lib/server/tours-page";

async function main() {
  clearToursPageCache();
  const partnerId = "cmxpsr8gq000009jnpltu1jdo";
  const cabinet = await listPartnerCabinetTours(partnerId, "TOUR-1112");
  const catalog = await loadToursCatalog();
  const publicIds = catalog.tours.map((tour) => tour.slug || tour.id);
  const cabinetIds = new Set(cabinet.map((tour) => tour.slug));
  const missing = publicIds.filter((id) => !cabinetIds.has(id));
  const extra = cabinet.filter((tour) => tour.slug === "cmxqaoxwm00040ajve7388kmv")[0];
  const opened = await getCatalogTour("cmxqaoxwm00040ajve7388kmv");
  console.log(
    JSON.stringify(
      {
        publicCount: catalog.tours.length,
        cabinetCount: cabinet.length,
        missingFromPartner: missing,
        extraTitle: extra?.title || "",
        extraLocation: extra ? `${extra.locationName}, ${extra.countryName}` : "",
        extraPrice: extra?.priceEur || 0,
        publicHasSlug: catalog.tours.some((tour) => tour.slug === "cmxqaoxwm00040ajve7388kmv"),
        detailTitle: opened?.title || "",
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
