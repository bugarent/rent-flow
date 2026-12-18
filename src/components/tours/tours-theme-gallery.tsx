import { TOUR_THEME_SHOTS } from "@/components/tours/tour-theme-shots";

/** Ten thematic tour photos under the catalog heading. Aspect boxes reserve space before the files load. */
export function ToursThemeGallery({ locale }: { locale: string }) {
  return (
    <ul className="mt-4 grid grid-cols-2 gap-3 min-[769px]:grid-cols-5">
      {TOUR_THEME_SHOTS.map((shot) => {
        const alt = shot.alt(locale);
        return (
          <li key={shot.webp} className="min-w-0">
            <figure className="min-w-0">
              <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100">
                <picture>
                  <source srcSet={shot.avif} type="image/avif" />
                  <img
                    src={shot.webp}
                    alt={alt}
                    width={shot.width}
                    height={shot.height}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                </picture>
              </div>
              <figcaption className="mt-1.5 line-clamp-2 text-xs leading-snug text-slate-600">{alt}</figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
