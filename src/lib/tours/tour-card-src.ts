import { displayImageUrl } from "@/lib/media/display-image";

/** Card-sized local tour photos. The originals stay for admin and full-size views. */
export function tourCardSrc(src: string | null | undefined): string {
  const raw = typeof src === "string" ? src.trim() : "";
  if (!raw) return "";
  if (/^\/images\/tours\/places\/[^/?#]+\.webp$/i.test(raw) && !raw.endsWith(".card.webp")) {
    return raw.replace(/\.webp$/i, ".card.webp");
  }
  if (/^\/images\/tours\/tour-(cave|jeep|active|relax)\.webp$/i.test(raw)) {
    return raw.replace(/\.webp$/i, ".card.webp");
  }
  if (raw.startsWith("/images/tours/") && !raw.includes("?")) return raw;
  return displayImageUrl(raw, 640, { forSrcset: true });
}
