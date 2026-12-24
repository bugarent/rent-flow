import type { Metadata } from "next";
import Link from "next/link";
import { readPreferences } from "@/lib/server/preferences";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { htmlSitemapCopy } from "@/lib/seo/html-sitemap-copy";
import { loadHtmlSitemap, type HtmlSitemapGroup } from "@/lib/seo/html-sitemap";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  const copy = htmlSitemapCopy(locale);
  return buildPageMetadata({
    title: `${copy.title} | Rent Airport Cars`,
    description: copy.lead,
    path: "/sitemap-html",
    locale,
  });
}

function LinkGroups({ groups }: { groups: HtmlSitemapGroup[] }) {
  if (!groups.length) return null;
  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.heading}>
          <h3 className="mb-2 text-sm font-bold text-[#0b1f4b]">{group.heading}</h3>
          <ul className="grid grid-cols-1 gap-x-4 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
            {group.links.map((link) => (
              <li key={link.href} className="min-w-0">
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 max-w-full items-center py-2 text-sm font-medium text-sky-800 hover:underline"
                >
                  <span className="break-words">{link.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default async function HtmlSitemapPage() {
  const { locale } = await readPreferences();
  const copy = htmlSitemapCopy(locale);
  const data = await loadHtmlSitemap(locale);

  return (
    <div className="bg-slate-100">
      <div className="border-b border-slate-200 bg-[#0b1f4b]">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{copy.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">{copy.lead}</p>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:py-10">
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-slate-900">{copy.airports}</h2>
          <LinkGroups groups={data.airports} />
        </section>
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-slate-900">{copy.cities}</h2>
          <LinkGroups groups={data.cities} />
        </section>
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-slate-900">{copy.cars}</h2>
          <LinkGroups groups={data.cars} />
        </section>
      </div>
    </div>
  );
}
