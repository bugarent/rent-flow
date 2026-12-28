import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { RacInlineLoader } from "@/components/layout/route-loading-spinner";
import { readPreferences } from "@/lib/server/preferences";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { getPageSeo } from "@/lib/seo/pages";

export async function generateMetadata(): Promise<Metadata> {
  const { locale } = await readPreferences();
  const page = getPageSeo("register", locale);
  return buildPageMetadata({
    title: page.title,
    description: page.description,
    path: "/register",
    locale,
    keywords: page.keywords,
    noIndex: true,
  });
}

export default function RegisterPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <Suspense fallback={<RacInlineLoader />}>
        <AuthCard />
      </Suspense>
    </div>
  );
}
