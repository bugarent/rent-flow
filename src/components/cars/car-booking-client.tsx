"use client";

import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { ReserveCheckout } from "@/components/cars/reserve-checkout";
import { RouteLoadingSpinner } from "@/components/layout/route-loading-spinner";

type Props = {
  params: Promise<{ id: string }>;
  /** Public car payload rendered on the server (same shape as GET /api/cars/[id]). */
  initialCar?: Record<string, unknown> | null;
  /** `startDate|endDate` the initial car was priced for. */
  initialRange?: string;
  /** Platform fee % for this pickup country — from SSR so pay-now amount paints immediately. */
  initialDepositPercent?: number;
  initialSiteDiscountPercent?: number;
};

export function CarBookingClient(props: Props) {
  return (
    <Suspense
      fallback={
        <RouteLoadingSpinner />
      }
    >
      <CarBookingForm {...props} />
    </Suspense>
  );
}

function CarBookingForm({
  params,
  initialCar,
  initialRange,
  initialDepositPercent,
  initialSiteDiscountPercent,
}: Props) {
  const { id: carId } = use(params);
  const searchParams = useSearchParams();

  return (
    <ReserveCheckout
      carId={carId}
      startDate={searchParams.get("startDate") || ""}
      endDate={searchParams.get("endDate") || ""}
      pickup={searchParams.get("pickup") || "KUT"}
      dropoff={searchParams.get("dropoff") || searchParams.get("pickup") || "KUT"}
      pickupAddress={searchParams.get("pickupAddress") || ""}
      dropoffAddress={searchParams.get("dropoffAddress") || ""}
      initialCar={initialCar}
      initialRange={initialRange}
      initialDepositPercent={initialDepositPercent}
      initialSiteDiscountPercent={initialSiteDiscountPercent}
    />
  );
}
