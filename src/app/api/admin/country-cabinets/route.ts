import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/sessions";
import { worldCountryName } from "@/lib/catalog/world-countries";
import {
  approveCountryCabinetApplication,
  rejectCountryCabinetApplication,
} from "@/lib/server/approve-country-cabinet";
import {
  getCountryCabinetUnreadTotal,
  listCountryCabinetApplications,
  markCountryCabinetRead,
} from "@/lib/server/partner-country-cabinets-store";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await listCountryCabinetApplications();
  const unread = await getCountryCabinetUnreadTotal();
  return NextResponse.json({
    unread,
    applications: rows.map((row) => ({
      id: row.id,
      status: row.status,
      parentPartnerId: row.parentPartnerId,
      parentEmail: row.parentEmail,
      parentCompanyName: row.parentCompanyName,
      countryIso2: row.countryIso2,
      countryName: worldCountryName(row.countryIso2),
      childPartnerId: row.childPartnerId,
      rejectionNote: row.rejectionNote,
      unreadForAdmin: row.unreadForAdmin,
      snapshot: row.snapshot,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
  });
}

const patchSchema = z.object({
  id: z.string().trim().min(1),
  action: z.enum(["APPROVE", "REJECT", "MARK_READ"]),
  note: z.string().trim().max(500).optional(),
});

export async function PATCH(req: Request) {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = patchSchema.parse(await req.json());
    if (body.action === "MARK_READ") {
      await markCountryCabinetRead(body.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "APPROVE") {
      const row = await approveCountryCabinetApplication(body.id);
      return NextResponse.json({ ok: true, application: row });
    }
    const row = await rejectCountryCabinetApplication(body.id, body.note || "");
    return NextResponse.json({ ok: true, application: row });
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    if (message === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (message === "rejected" || message === "already_approved") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (message === "db_offline") {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("[admin/country-cabinets PATCH]", error);
    return NextResponse.json({ error: "Could not update application" }, { status: 500 });
  }
}
