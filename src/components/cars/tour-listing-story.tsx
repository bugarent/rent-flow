"use client";

import { usePreferences } from "@/components/providers/preferences-context";
import { tourUi } from "@/lib/tours/tour-ui";
import {
  readTourStory,
  tourGroupSummary,
  tourPerPersonPriceLabel,
  tourScheduleDayLabel,
} from "@/lib/tours/tour-story";

/** Day-by-day plan shown when a customer opens a tour listing. */
export function TourListingStory({
  locale,
  details,
}: {
  locale: string;
  details: unknown;
}) {
  const { formatPrice } = usePreferences();
  const story = readTourStory(details);
  if (!story) return null;
  const filled = story.days
    .map((text, index) => ({ day: index + 1, text: text.trim() }))
    .filter((row) => row.text);
  const people = tourGroupSummary(locale, story.groupSize, story.minPeople);
  const price =
    story.pricePerPersonEur != null ? tourPerPersonPriceLabel(locale, formatPrice(story.pricePerPersonEur)) : "";
  if (!story.summary.trim() && filled.length === 0 && !people && !price) return null;
  const heading = tourUi(locale, "Tour plan", "ტურის განრიგი", "Программа тура");

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      {people || price ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-bold text-[#0b1f4b]">
          {people ? <span>{people}</span> : null}
          {price ? <span className="text-[#15803d]">{price}</span> : null}
        </p>
      ) : null}
      {story.summary.trim() ? (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{story.summary.trim()}</p>
      ) : null}
      {filled.length ? (
        <div>
          <h2 className="text-sm font-extrabold text-[#0b1f4b]">{heading}</h2>
          <ol className="mt-2 space-y-3">
            {filled.map((row) => (
              <li key={row.day} className="min-w-0">
                <p className="text-sm font-extrabold text-[#0b1f4b]">{tourScheduleDayLabel(locale, row.day)}</p>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{row.text}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  );
}
