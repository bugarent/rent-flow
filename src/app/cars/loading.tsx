import { RacInlineLoader } from "@/components/layout/route-loading-spinner";

/** Shown at once while the search results load, so the page is never a blank white screen. */
export default function CarsLoading() {
  return <RacInlineLoader className="min-h-[70dvh] bg-white" />;
}
