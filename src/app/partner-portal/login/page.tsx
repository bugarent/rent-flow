import { Suspense } from "react";
import { PartnerCompanyAuthScreen } from "@/components/partner/partner-company-auth-screen";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";

export default function PartnerPortalLoginPage() {
  return (
    <Suspense
      fallback={
        <RouteLoadingSpinner />
      }
    >
      <PartnerCompanyAuthScreen initialMode="login" />
    </Suspense>
  );
}
