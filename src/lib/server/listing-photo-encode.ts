import sharp, { type OutputInfo } from "sharp";

/** Longest side kept for a listing photo. Larger originals are only scaled down. */
export const LISTING_PHOTO_MAX_EDGE = 1600;
const AVIF_QUALITY = 60;

export type EncodedListingPhoto = {
  bytes: Buffer;
  contentType: "image/avif" | "image/webp";
  ext: "avif" | "webp";
};

/**
 * Car and tour listing photos as AVIF: about a third lighter than WebP at the
 * same visible sharpness. Falls back to WebP if AVIF cannot be written.
 */
export async function encodeListingPhoto(bytes: Uint8Array): Promise<EncodedListingPhoto | null> {
  let pixels: { data: Buffer; info: OutputInfo };
  try {
    pixels = await sharp(bytes, { failOn: "none", animated: false, limitInputPixels: 120_000_000 })
      .rotate()
      .resize({
        width: LISTING_PHOTO_MAX_EDGE,
        height: LISTING_PHOTO_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColourspace("srgb")
      .raw()
      .toBuffer({ resolveWithObject: true });
  } catch {
    return null;
  }
  const { width, height, channels } = pixels.info;
  const source = () => sharp(pixels.data, { raw: { width, height, channels } });
  try {
    const out = await source().avif({ quality: AVIF_QUALITY, effort: 3 }).toBuffer();
    if (out.length > 80) return { bytes: out, contentType: "image/avif", ext: "avif" };
  } catch {
    /* try WebP below */
  }
  try {
    const out = await source().webp({ quality: 80, effort: 4 }).toBuffer();
    if (out.length > 80) return { bytes: out, contentType: "image/webp", ext: "webp" };
  } catch {
    /* unreadable image */
  }
  return null;
}
