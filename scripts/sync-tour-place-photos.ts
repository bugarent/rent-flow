import { prisma } from "../src/lib/prisma";
import { allDedicatedTours, TOUR_PARTNER_CODE } from "../src/lib/tours/dedicated-catalog";
import { ensureTourTables } from "../src/lib/server/tour-tables";
import { clearToursPageCache } from "../src/lib/server/tours-page";

async function main() {
  const keep = new Map(allDedicatedTours().map((tour) => [tour.slug, tour]));
  await ensureTourTables();
  const rows = await prisma.tourListing.findMany({
    select: { slug: true, status: true, partnerCode: true, imageUrls: true, locationName: true },
  });
  let updated = 0;
  let hidden = 0;
  const left: string[] = [];
  for (const row of rows) {
    const tour = keep.get(row.slug);
    if (tour) {
      if (row.status === "HIDDEN") {
        left.push(`hidden-kept ${row.slug}`);
        continue;
      }
      await prisma.tourListing.update({
        where: { slug: row.slug },
        data: { imageUrls: tour.imageUrls, locationName: tour.locationName },
      });
      updated += 1;
      continue;
    }
    if (row.partnerCode === TOUR_PARTNER_CODE && row.status !== "HIDDEN") {
      await prisma.tourListing.update({
        where: { slug: row.slug },
        data: { status: "HIDDEN" },
      });
      hidden += 1;
      left.push(`hide ${row.slug}`);
      continue;
    }
    left.push(`keep-other ${row.partnerCode} ${row.slug} ${row.status}`);
  }
  clearToursPageCache();
  console.log(JSON.stringify({ rows: rows.length, updated, hidden, notes: left }, null, 2));
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
