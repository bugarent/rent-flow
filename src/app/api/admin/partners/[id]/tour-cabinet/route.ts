import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/sessions";
import { loadFleetTourCabinetView } from "@/lib/server/fleet-tour-cabinet-view";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdminApi())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  try {
    const cabinet = await loadFleetTourCabinetView(id);
    return NextResponse.json({ cabinet }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[admin/partners tour-cabinet]", id, error);
    return NextResponse.json({ error: "Could not load tours" }, { status: 500 });
  }
}
