import { displayImageUrl } from "@/lib/media/display-image";

const LISTING_PHOTO = /^\/images\/tours\/((?:places\/[^/?#.]+)|tour-(?:cave|hike|jeep|active|relax))(?:\.card)?\.(?:webp|avif)$/i;

/** Built-in tour listing photos are served as AVIF. Other URLs pass through. */
export function tourListingPhoto(src: string): string {
  const match = LISTING_PHOTO.exec(src);
  return match ? `/images/tours/${match[1]}.avif` : src;
}

/** Card-sized local tour photos. The originals stay for admin and full-size views. */
export function tourCardSrc(src: string | null | undefined): string {
  const raw = typeof src === "string" ? src.trim() : "";
  if (!raw) return "";
  const match = LISTING_PHOTO.exec(raw);
  if (match) return `/images/tours/${match[1]}.card.avif`;
  if (raw.startsWith("/images/tours/") && !raw.includes("?")) return raw;
  return displayImageUrl(raw, 640, { forSrcset: true });
}
