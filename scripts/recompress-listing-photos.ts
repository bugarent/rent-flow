/**
 * Re-encode stored car and tour listing photos as AVIF.
 * Usage: node --require ./scripts/register-server-only.cjs --import tsx --env-file=.env scripts/recompress-listing-photos.ts [--limit=20] [--apply]
 */
import { prisma } from "@/lib/prisma";
import { recompressListingPhotos } from "@/lib/server/recompress-listing-photos";

const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
recompressListingPhotos({
  limit: limitArg ? Number(limitArg.split("=")[1]) : undefined,
  apply: process.argv.includes("--apply"),
})
  .then((result) => console.log(JSON.stringify(result)))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
