import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/sessions";
import { worldCountryName } from "@/lib/catalog/world-countries";
import { formatPartnerCode } from "@/lib/ids";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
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

async function parentPartnerCodes(
  rows: Array<{ parentPartnerId: string; parentEmail: string }>,
): Promise<Map<string, string | null>> {
  const codes = new Map<string, string | null>();
  const ids = [...new Set(rows.map((row) => row.parentPartnerId).filter(Boolean))];
  if (!ids.length) return codes;

  try {
    const partners = await prisma.partner.findMany({
      where: { id: { in: ids } },
      select: { id: true, sequentialNumber: true },
    });
    for (const partner of partners) {
      codes.set(partner.id, formatPartnerCode(partner.sequentialNumber));
    }
  } catch (error) {
    if (!isDbOfflineError(error)) {
      console.warn("[admin/country-cabinets] parent codes", error);
    }
  }

  const missing = ids.filter((id) => !codes.has(id));
  if (!missing.length) return codes;

  try {
    const { getFilePartnerById, findFilePartnerSequentialByEmail } = await import(
      "@/lib/server/partner-applications-store"
    );
    for (const id of missing) {
      const file = await getFilePartnerById(id);
      if (file?.sequentialNumber != null) {
        codes.set(id, formatPartnerCode(file.sequentialNumber));
        continue;
      }
      const email = rows.find((row) => row.parentPartnerId === id)?.parentEmail || "";
      const fromEmail = email ? await findFilePartnerSequentialByEmail(email) : null;
      codes.set(id, formatPartnerCode(fromEmail));
    }
  } catch {
    for (const id of missing) {
      if (!codes.has(id)) codes.set(id, null);
    }
  }

  return codes;
}

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await listCountryCabinetApplications();
  const unread = await getCountryCabinetUnreadTotal();
  const codes = await parentPartnerCodes(rows);
  return NextResponse.json({
    unread,
    applications: rows.map((row) => ({
      id: row.id,
      status: row.status,
      parentPartnerId: row.parentPartnerId,
      parentPartnerCode: codes.get(row.parentPartnerId) ?? null,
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
