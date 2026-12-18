import { ToursPageSkeleton } from "@/components/tours/tours-page-skeleton";
import { readPreferences } from "@/lib/server/preferences";

/** Shown the moment Tours is clicked, before partner data is ready. */
export default async function ToursLoading() {
  const { locale } = await readPreferences();
  return <ToursPageSkeleton locale={locale} />;
}
