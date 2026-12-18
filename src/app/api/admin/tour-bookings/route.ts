import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { listTourBookings, setTourBookingStatus } from "@/lib/server/tour-listings-store";

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const bookings = await listTourBookings();
    return NextResponse.json({ bookings });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const id = String(body?.id || "");
  const status = String(body?.status || "");
  if (!id) return NextResponse.json({ error: "Missing booking" }, { status: 400 });
  try {
    const saved = await setTourBookingStatus(id, status);
    return NextResponse.json(saved);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed" }, { status: 400 });
  }
}
