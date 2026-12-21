/**
 * Mountain horse-rider photo behind the tour add/edit form. It is a small compressed
 * image (about 50–90 KB), fixed to the screen so it never stretches the page, and it
 * sits under the form cards without blocking clicks.
 */
export function TourEditorBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#dfe7e1]">
      <picture>
        <source srcSet="/images/tours/partner-backdrop.avif" type="image/avif" />
        <img
          src="/images/tours/partner-backdrop.webp"
          alt=""
          width={1400}
          height={788}
          decoding="async"
          fetchPriority="low"
          // On wide screens the photo is enlarged and shifted so the rider stays in the left gutter, not behind the form.
          className="h-full w-full object-cover object-[center_55%] lg:-ml-[61vw] lg:w-[160%] lg:max-w-none"
        />
      </picture>
      <div className="absolute inset-0 bg-gradient-to-b from-white/60 via-white/20 to-[#0b1f4b]/25" />
    </div>
  );
}
