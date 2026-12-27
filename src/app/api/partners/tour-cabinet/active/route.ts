import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { ACTIVE_CABINET_COOKIE } from "@/lib/partners/active-cabinet-cookie";
import { tourCabinetIsLive } from "@/lib/partners/tour-cabinet";
import { resolveRootPartner } from "@/lib/server/active-partner";
import { getTourCabinetForParent } from "@/lib/server/partner-tour-cabinets-store";
import { listCountryCabinetsForParent } from "@/lib/server/partner-country-cabinets-store";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** "tour" opens the approved tours cabinet. Otherwise a fleet partner id, or empty for the main cabinet. */
  target: z.enum(["tour", "fleet"]),
  partnerId: z.string().trim().nullable().optional(),
});

function cabinetCookie(res: NextResponse, partnerId: string | null) {
  if (!partnerId) {
    res.cookies.set(ACTIVE_CABINET_COOKIE, "", { path: "/", maxAge: 0 });
    return;
  }
  res.cookies.set(ACTIVE_CABINET_COOKIE, partnerId, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function POST(req: Request) {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const root = await resolveRootPartner(session.user.id, session.user.email);
  if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });

  let target: "tour" | "fleet" = "fleet";
  let partnerId = "";
  try {
    const body = bodySchema.parse(await req.json());
    target = body.target;
    partnerId = (body.partnerId || "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (target === "tour") {
    const row = await getTourCabinetForParent(root.id);
    if (!tourCabinetIsLive(row) || !row?.childPartnerId) {
      return NextResponse.json({ error: "Tour cabinet is not active" }, { status: 409 });
    }
    const res = NextResponse.json({ activePartnerId: row.childPartnerId, tourCabinet: true });
    cabinetCookie(res, row.childPartnerId);
    return res;
  }

  if (!partnerId || partnerId === root.id) {
    const res = NextResponse.json({ activePartnerId: root.id, tourCabinet: false });
    cabinetCookie(res, null);
    return res;
  }

  const approved = await listCountryCabinetsForParent(root.id);
  const match = approved.find(
    (row) => row.status === "APPROVED" && row.childPartnerId === partnerId,
  );
  if (!match?.childPartnerId) {
    return NextResponse.json({ error: "Cabinet not found" }, { status: 404 });
  }
  const res = NextResponse.json({ activePartnerId: partnerId, tourCabinet: false });
  cabinetCookie(res, partnerId);
  return res;
}
