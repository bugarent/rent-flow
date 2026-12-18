import { recompressStoredTourPhotos } from "@/lib/server/recompress-tour-photos";

const result = await recompressStoredTourPhotos();
console.log(JSON.stringify(result));
