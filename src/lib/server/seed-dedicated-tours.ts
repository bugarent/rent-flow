import { prisma } from "@/lib/prisma";
import { parseCompanySettings } from "@/lib/partners/company-settings";
import { formatTourCode } from "@/lib/ids";
import {
  TOUR_PARTNER_CODE,
  TOUR_PARTNER_EMAIL,
  allDedicatedTours,
  type DedicatedTour,
} from "@/lib/tours/dedicated-catalog";
import { ensureTourTables } from "@/lib/server/tour-tables";

async function resolveTourPartner() {
  const partners = await prisma.partner.findMany({
    select: { id: true, companySettings: true, user: { select: { email: true } } },
  });
  for (const partner of partners) {
    const settings = parseCompanySettings(partner.companySettings);
    const code = formatTourCode(settings.tourSequentialNumber);
    const email = partner.user?.email?.toLowerCase() || "";
    if (code === TOUR_PARTNER_CODE || email === TOUR_PARTNER_EMAIL) {
      return { partnerId: partner.id, partnerCode: code || TOUR_PARTNER_CODE };
    }
  }
  return null;
}

function toData(tour: DedicatedTour, partnerId: string) {
  return {
    id: tour.id || tour.slug,
    partnerId,
    partnerCode: tour.partnerCode || TOUR_PARTNER_CODE,
    locationId: tour.locationId,
    slug: tour.slug,
    countryIso2: tour.countryIso2,
    countryName: tour.countryName,
    locationName: tour.locationName,
    title: tour.title,
    summary: tour.summary,
    description: tour.description,
    category: tour.category,
    durationLabel: tour.durationLabel,
    durationHours: tour.durationHours,
    priceEur: tour.priceEur,
    languages: tour.languages,
    timeslots: tour.timeslots,
    includedItems: tour.includedItems,
    notIncludedItems: tour.notIncludedItems,
    itinerary: tour.itinerary,
    startPoint: tour.startPoint,
    endPoint: tour.endPoint,
    additionalInfo: tour.additionalInfo,
    tickets: tour.tickets,
    imageUrls: tour.imageUrls,
    groupSize: tour.groupSize,
    minPeople: tour.minPeople,
    status: "APPROVED",
  };
}

/** Upsert the 22-location catalog. Updates only partner ownership so later edits stay. */
export async function seedDedicatedCatalog() {
  const owner = (await resolveTourPartner()) || {
    partnerId: "tour-1112",
    partnerCode: TOUR_PARTNER_CODE,
  };
  await ensureTourTables();
  let count = 0;
  for (const tour of allDedicatedTours()) {
    const data = toData({ ...tour, partnerCode: owner.partnerCode }, owner.partnerId);
    await prisma.tourListing.upsert({
      where: { slug: tour.slug },
      create: data,
      update: { partnerId: owner.partnerId, partnerCode: owner.partnerCode },
    });
    count += 1;
  }
  return { count, partnerId: owner.partnerId, partnerCode: owner.partnerCode };
}
