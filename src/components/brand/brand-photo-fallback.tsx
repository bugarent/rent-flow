import { BRAND_LOGO_WEBP } from "@/lib/brand-logo";

/** Fills an empty photo slot with the site logo. */
export function BrandPhotoFallback({ className = "h-full w-full" }: { className?: string }) {
  return (
    <span className={`flex items-center justify-center bg-slate-100 ${className}`} aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_LOGO_WEBP}
        alt=""
        width={96}
        height={96}
        loading="lazy"
        decoding="async"
        className="h-3/5 max-h-24 w-auto max-w-[80%] object-contain"
      />
    </span>
  );
}
