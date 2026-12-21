"use client";

import { resolveHomepageInfoIcon } from "@/lib/catalog/homepage-info-icons";
import type { HomepageInfoContent } from "@/lib/catalog/homepage-info";
import { HomeSectionHeading } from "@/components/landing/home-section-heading";
import { usePreferences } from "@/components/providers/preferences-context";
import { knownText } from "@/lib/i18n/known-record-text";

function showRecord(locale: string, canonical: string, map?: Partial<Record<string, string>>) {
  const saved = map?.[locale]?.trim();
  if (saved) return saved;
  return knownText(locale, canonical);
}

export function WhyChooseUsPanel({ content }: { content: HomepageInfoContent }) {
  const { locale } = usePreferences();
  const why = content.blocks.filter((b) => b.section === "why").sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <section id="why-choose-us" className="scroll-mt-24 bg-white px-3 py-10 sm:px-4 sm:py-14">
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <HomeSectionHeading title={showRecord(locale, content.whyTitle, content.whyTitleI18n)} />
        <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3">
          {why.map((item) => {
            const Icon = resolveHomepageInfoIcon(item.iconKey);
            return (
              <article
                key={item.id}
                className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1d6fe8]/10 text-[#1d6fe8]">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="mb-1.5 text-lg font-bold text-[#0b1f4b]">{showRecord(locale, item.title, item.titleI18n)}</h3>
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  {showRecord(locale, item.body, item.bodyI18n)}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function HowItWorksPanel({ content }: { content: HomepageInfoContent }) {
  const { locale } = usePreferences();
  const how = content.blocks.filter((b) => b.section === "how").sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <section id="how-it-works" className="scroll-mt-24 bg-slate-50 px-3 py-10 sm:px-4 sm:py-14">
      <div className="mx-auto w-full min-w-0 max-w-6xl">
        <HomeSectionHeading title={showRecord(locale, content.howTitle, content.howTitleI18n)} />
        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {how.map((item, index) => {
            const Icon = resolveHomepageInfoIcon(item.iconKey);
            return (
              <li
                key={item.id}
                className="relative min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
              >
                <span className="absolute right-4 top-3 text-4xl font-extrabold leading-none text-slate-100" aria-hidden>
                  {index + 1}
                </span>
                <span className="relative mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1d6fe8] text-white">
                  <Icon className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="relative text-lg font-bold text-[#0b1f4b]">{showRecord(locale, item.title, item.titleI18n)}</h3>
                <p className="relative mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-base">
                  {showRecord(locale, item.body, item.bodyI18n)}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
