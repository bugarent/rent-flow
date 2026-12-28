import { tourCardSrc } from "@/lib/tours/tour-card-src";
import { BrandPhotoFallback } from "@/components/brand/brand-photo-fallback";

/**
 * Tour card photo. The img is visible in the first HTML, so the card does not
 * wait for hydration or a second image pass.
 */
export function TourCardImage({
  src,
  alt,
  priority = false,
}: {
  src?: string | null;
  alt: string;
  priority?: boolean;
}) {
  const url = tourCardSrc(src);
  if (!url) return <BrandPhotoFallback className="absolute inset-0" />;
  return (
    <img
      src={url}
      alt={alt}
      className="absolute inset-0 h-full w-full object-cover object-center"
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
    />
  );
}
