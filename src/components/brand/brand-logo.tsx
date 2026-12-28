import { BRAND_LOGO_WEBP } from "@/lib/brand-logo";

export const BRAND_NAVY = "#1A3B5D";
export const BRAND_ORANGE = "#e67e22";
/** Accent blue used on the final word of the mark. */
export const BRAND_SLATE = "#1878c4";

/** Always Latin brand mark — never localized / never machine-translated. No ".com" in the label. */
export const BRAND_WORDMARK = "Rent Airport Cars";

const LOGO_SRC = BRAND_LOGO_WEBP;

export function BrandLogo({
  className = "",
  size = "md",
  light = false,
}: {
  className?: string;
  size?: "md" | "lg" | "xl";
  /** White wordmark for dark photo backgrounds (home hero header). */
  light?: boolean;
}) {
  const mark =
    size === "xl"
      ? "h-10 w-10 sm:h-12 sm:w-12 lg:h-14 lg:w-14"
      : size === "lg"
        ? "h-9 w-9 sm:h-11 sm:w-11 lg:h-12 lg:w-12"
        : "h-8 w-8 sm:h-10 sm:w-10 lg:h-11 lg:w-11";
  const word =
    size === "xl"
      ? "text-[13px] sm:text-xl lg:text-[22px]"
      : size === "lg"
        ? "text-[13px] sm:text-lg lg:text-[19px]"
        : "text-[13px] sm:text-[17px] lg:text-[18px]";
  const gap =
    size === "xl" ? "gap-1.5 sm:gap-3" : size === "lg" ? "gap-1.5 sm:gap-2.5" : "gap-1.5 sm:gap-2";

  return (
    <span
      className={`notranslate inline-flex min-w-0 max-w-full items-center ${gap} ${className}`}
      lang="en"
      translate="no"
      data-nosnippet
    >
      <img
        src={LOGO_SRC}
        alt=""
        width={112}
        height={112}
        className={`${mark} shrink-0 object-contain`}
        decoding="async"
      />
      <span
        className={`min-w-0 truncate whitespace-nowrap font-[family-name:var(--font-brand)] font-semibold leading-none tracking-[-0.02em] ${word}`}
      >
        <span className={light ? "text-white" : "text-[color:var(--brand-navy)]"}>Rent</span>
        <span className={light ? "text-white" : "text-[color:var(--brand-navy)]"}>{"\u00A0"}</span>
        <span className={light ? "text-[#34d399]" : "text-[#0a8f55]"}>Airport</span>
        <span className={light ? "text-white" : "text-[color:var(--brand-navy)]"}>{"\u00A0"}</span>
        <span className={light ? "text-white" : "text-[#14629a]"}>Cars</span>
      </span>
    </span>
  );
}
