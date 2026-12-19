import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const airports = await prisma.airport.findMany({
  where: {
    OR: [
      { iata: { in: ["KUT", "TBS", "BUS", "CITY-GE-kutaisi", "CITY-GE-KUTAISI"] } },
      { iata: { contains: "kutaisi", mode: "insensitive" } },
    ],
  },
  select: { id: true, iata: true, city: true, name: true, countryIso2: true },
});
console.log("airports", JSON.stringify(airports, null, 2));
const ids = airports.map((row) => row.id);
const locs = await prisma.deliveryLocation.findMany({
  where: { airportId: { in: ids } },
  select: { id: true, airportId: true, isActive: true, maxDeliveryPriceEur: true },
});
console.log("locations", JSON.stringify(locs, null, 2));
await prisma.$disconnect();
