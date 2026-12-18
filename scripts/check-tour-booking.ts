import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const envFile = resolve(process.cwd(), ".env");
if (existsSync(envFile)) {
  for (const raw of readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

process.env.DB_CONNECT_TIMEOUT_MS ??= "20000";
process.env.DB_QUERY_TIMEOUT_MS ??= "60000";

async function main() {
  const { prisma } = await import("../src/lib/prisma");
  const { findDedicatedTour } = await import("../src/lib/tours/dedicated-catalog");
  const tour = findDedicatedTour("rome-colosseum-forum");
  if (!tour) throw new Error("missing tour");
  const count = await prisma.tourBooking.count();
  const saved = await prisma.tourBooking.create({
    data: {
      reference: `TB-CHECK-${Date.now()}`,
      bookingType: "tour",
      tourId: tour.id,
      locationId: tour.locationId,
      partnerId: "check",
      partnerCode: "TOUR-1112",
      tourTitle: tour.title,
      locationName: tour.locationName,
      tourDate: "2026-12-22",
      timeslot: "09:00",
      language: "English",
      ticketTitle: "1 × Adult",
      guests: 1,
      ticketLines: [{ ticketId: "adult", title: "Adult", qty: 1, priceEur: 68 }],
      travelerNames: "Nino Beridze",
      firstName: "Nino",
      lastName: "Beridze",
      email: "nino.tour.check@example.com",
      phone: "+995555123456",
      specialRequirements: "",
      totalEur: 68,
      currency: "EUR",
      status: "PENDING",
    },
  });
  const row = await prisma.tourBooking.findUnique({ where: { id: saved.id } });
  console.log(
    JSON.stringify({
      before: count,
      id: row?.id,
      reference: row?.reference,
      total: Number(row?.totalEur),
      partner: row?.partnerCode,
      type: row?.bookingType,
    }),
  );
  await prisma.tourBooking.delete({ where: { id: saved.id } });
  if (typeof prisma.$disconnect === "function") await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
