import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/sessions";
import { formatPartnerCode } from "@/lib/ids";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";
import {
  approveTourCabinetApplication,
  rejectTourCabinetApplication,
} from "@/lib/server/approve-tour-cabinet";
import {
  getTourCabinetUnreadTotal,
  listTourCabinetApplications,
  markTourCabinetRead,
} from "@/lib/server/partner-tour-cabinets-store";

export const dynamic = "force-dynamic";

async function parentPartnerCodes(
  rows: Array<{ parentPartnerId: string }>,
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
      console.warn("[admin/tour-cabinets] parent codes", error);
    }
  }
  return codes;
}

export async function GET() {
  const session = await requireAdminApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rows = await listTourCabinetApplications();
  const unread = await getTourCabinetUnreadTotal();
  const codes = await parentPartnerCodes(rows);
  return NextResponse.json({
    unread,
    applications: rows.map((row) => ({
      id: row.id,
      status: row.status,
      enabled: row.enabled,
      parentPartnerId: row.parentPartnerId,
      parentPartnerCode: codes.get(row.parentPartnerId) ?? null,
      parentEmail: row.parentEmail,
      parentCompanyName: row.parentCompanyName,
      childPartnerId: row.childPartnerId,
      rejectionNote: row.rejectionNote,
      unreadForAdmin: row.unreadForAdmin,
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
      await markTourCabinetRead(body.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "APPROVE") {
      const row = await approveTourCabinetApplication(body.id);
      const { invalidateAdminModerationUnread } = await import(
        "@/lib/server/admin-moderation-unread"
      );
      invalidateAdminModerationUnread();
      return NextResponse.json({ ok: true, application: row });
    }
    const row = await rejectTourCabinetApplication(body.id, body.note || "");
    const { invalidateAdminModerationUnread } = await import(
      "@/lib/server/admin-moderation-unread"
    );
    invalidateAdminModerationUnread();
    return NextResponse.json({ ok: true, application: row });
  } catch (error) {
    const message = error instanceof Error ? error.message : "failed";
    if (message === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (message === "rejected" || message === "already_approved" || message === "already_tour") {
      return NextResponse.json({ error: message }, { status: 409 });
    }
    if (message === "db_offline" || message === "parent_missing") {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    console.error("[admin/tour-cabinets PATCH]", error);
    return NextResponse.json({ error: "Could not update application" }, { status: 500 });
  }
}
