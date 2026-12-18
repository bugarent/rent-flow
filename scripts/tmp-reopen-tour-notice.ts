import { prisma } from "../src/lib/prisma";

async function main() {
const key = "bookings/tour-booking-unread.json";
const row = await prisma.jsonStore.findUnique({ where: { key } });
const payload = (row?.payload ?? {}) as {
  adminIds?: string[];
  partnerIds?: string[];
  adminOpenedIds?: string[];
  partnerHandledIds?: string[];
};
payload.adminOpenedIds = [];
await prisma.jsonStore.upsert({
  where: { key },
  create: { key, payload },
  update: { payload },
});
console.log(
  JSON.stringify({
    found: Boolean(row),
    opened: payload.adminOpenedIds.length,
    handled: (payload.partnerHandledIds || []).length,
  }),
);
await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await prisma.$disconnect();
  process.exit(1);
});
