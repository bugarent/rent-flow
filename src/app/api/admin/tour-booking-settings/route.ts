import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/auth/sessions";
import { DEPOSIT_MAX_PERCENT, DEPOSIT_MIN_PERCENT } from "@/lib/brand";
import {
  getTourBookingSettings,
  saveTourBookingPlatformPercents,
} from "@/lib/server/tour-booking-settings-store";

const schema = z
  .object({
    depositPercent: z.number().int().min(DEPOSIT_MIN_PERCENT).max(DEPOSIT_MAX_PERCENT),
    siteDiscountPercent: z.number().int().min(0).max(DEPOSIT_MAX_PERCENT),
  })
  .refine((value) => value.siteDiscountPercent <= value.depositPercent, {
    path: ["siteDiscountPercent"],
    message: "Tour discount cannot exceed the tour online percent",
  });

async function requireAdminApi() {
  const session = await getAdminSession();
  if (!session || session.user.role !== "ADMIN") return null;
  return session;
}

export async function GET() {
  if (!(await requireAdminApi())) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const settings = await getTourBookingSettings();
  return NextResponse.json(
    {
      depositPercent: settings.depositPercent,
      siteDiscountPercent: settings.siteDiscountPercent,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(req: Request) {
  if (!(await requireAdminApi())) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  try {
    const body = schema.parse(await req.json());
    const settings = await saveTourBookingPlatformPercents(body);
    return NextResponse.json({
      ok: true,
      depositPercent: settings.depositPercent,
      siteDiscountPercent: settings.siteDiscountPercent,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid tour settings" }, { status: 400 });
    }
    return NextResponse.json({ error: "Failed to save tour settings" }, { status: 500 });
  }
}
