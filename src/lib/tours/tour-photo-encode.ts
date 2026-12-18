import sharp from "sharp";

/**
 * Tour photos only. AVIF at a high setting is smaller than JPEG/PNG/WebP
 * and keeps the same detail on screen. Nothing is enlarged.
 */
export async function encodeTourPhoto(bytes: Uint8Array): Promise<Buffer | null> {
  try {
    const out = await sharp(bytes, { failOn: "none", animated: false, limitInputPixels: 120_000_000 })
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .avif({ quality: 70, effort: 5, chromaSubsampling: "4:4:4" })
      .toBuffer();
    return out.length > 80 && out.length < bytes.length ? out : null;
  } catch {
    return null;
  }
}
