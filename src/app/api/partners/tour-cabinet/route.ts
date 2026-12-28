import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { primaryBusinessSector } from "@/lib/partners/business-sectors";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import { resolveActivePartner, resolveRootPartner } from "@/lib/server/active-partner";
import {
  readCompanySettingsFile,
  resolveCompanySettings,
} from "@/lib/server/partner-company-settings-store";
import { LOCAL_PARTNER_ID } from "@/lib/auth/local-partner-store";
import {
  cancelPendingTourCabinet,
  getTourCabinetForParent,
  requestTourCabinet,
  setTourCabinetEnabled,
} from "@/lib/server/partner-tour-cabinets-store";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  enabled: z.boolean(),
});

async function rootIsFleet(rootId: string): Promise<boolean> {
  try {
    const partner = await prisma.partner.findUnique({
      where: { id: rootId },
      select: { id: true, companySettings: true, companyName: true, email: true, phone: true },
    });
    if (partner) {
      const settings = await resolveCompanySettings(partner);
      return primaryBusinessSector(settings.businessSectors) !== "tour";
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const file = await readCompanySettingsFile(rootId).catch(() => null);
  if (file) return primaryBusinessSector(file.businessSectors) !== "tour";
  // Local / file fleet cabinets have no Prisma row until they are saved online.
  return rootId === LOCAL_PARTNER_ID || rootId.startsWith("file-partner-");
}

export async function GET() {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const root = await resolveRootPartner(session.user.id, session.user.email);
  if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });

  const [active, row, fleetRoot] = await Promise.all([
    resolveActivePartner(session.user.id, session.user.email),
    getTourCabinetForParent(root.id),
    rootIsFleet(root.id),
  ]);

  return NextResponse.json({
    parentPartnerId: root.id,
    activePartnerId: active?.id || root.id,
    canRequest: fleetRoot,
    status: row?.status ?? null,
    enabled: Boolean(row?.enabled),
    live: tourCabinetIsLive(row),
    childPartnerId: row?.childPartnerId ?? null,
    rejectionNote: row?.rejectionNote ?? null,
    onTourCabinet: Boolean(row?.childPartnerId && active?.id === row.childPartnerId),
  });
}

export async function POST(req: Request) {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const root = await resolveRootPartner(session.user.id, session.user.email);
  if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });
  if (!(await rootIsFleet(root.id))) {
    return NextResponse.json({ error: "Tour offer is only for car cabinets." }, { status: 403 });
  }

  let enabled = false;
  try {
    enabled = bodySchema.parse(await req.json()).enabled;
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    if (enabled) {
      const row = await requestTourCabinet({
        parentPartnerId: root.id,
        parentEmail: root.email || session.user.email || "",
        parentCompanyName: root.companyName,
      });
      if (row.status === "PENDING") {
        const { invalidateAdminModerationUnread } = await import(
          "@/lib/server/admin-moderation-unread"
        );
        invalidateAdminModerationUnread();
      }
      return NextResponse.json({
        status: row.status,
        enabled: row.enabled,
        live: tourCabinetIsLive(row),
        childPartnerId: row.childPartnerId,
      });
    }

    const current = await getTourCabinetForParent(root.id);
    if (current?.status === "PENDING") {
      await cancelPendingTourCabinet(root.id);
      const { invalidateAdminModerationUnread } = await import(
        "@/lib/server/admin-moderation-unread"
      );
      invalidateAdminModerationUnread();
      return NextResponse.json({ status: "CANCELLED", enabled: false, live: false, childPartnerId: null });
    }
    if (current?.status === "APPROVED") {
      const row = await setTourCabinetEnabled(root.id, false);
      return NextResponse.json({
        status: row?.status ?? "APPROVED",
        enabled: false,
        live: false,
        childPartnerId: row?.childPartnerId ?? current.childPartnerId,
      });
    }
    return NextResponse.json({ status: current?.status ?? null, enabled: false, live: false });
  } catch (error) {
    console.error("[tour-cabinet POST]", error);
    return NextResponse.json({ error: "Could not update tour offer" }, { status: 500 });
  }
}
