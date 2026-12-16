import { uiText } from "@/lib/i18n/ui-text";
import { readTourStory, tourScheduleDayLabel } from "@/lib/tours/tour-story";

/** Day-by-day plan shown when a customer opens a tour listing. */
export function TourListingStory({
  locale,
  details,
}: {
  locale: string;
  details: unknown;
}) {
  const story = readTourStory(details);
  if (!story) return null;
  const filled = story.days
    .map((text, index) => ({ day: index + 1, text: text.trim() }))
    .filter((row) => row.text);
  if (!story.summary.trim() && filled.length === 0) return null;
  const heading = uiText(locale, "Tour plan", "ტურის განრიგი", "Программа тура");

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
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
