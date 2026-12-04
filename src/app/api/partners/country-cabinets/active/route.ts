import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { ACTIVE_CABINET_COOKIE } from "@/lib/partners/active-cabinet-cookie";
import { resolveRootPartner } from "@/lib/server/active-partner";
import { listCountryCabinetsForParent } from "@/lib/server/partner-country-cabinets-store";
import { partnerCanAccessPortal } from "@/lib/auth/partner-access";
import { prisma } from "@/lib/prisma";
import { isDbOfflineError } from "@/lib/server/db-errors";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** Root cabinet when empty/null; otherwise approved child partner id. */
  partnerId: z.string().trim().nullable().optional(),
});

export async function POST(req: Request) {
  const session = await requirePartnerApi();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const root = await resolveRootPartner(session.user.id, session.user.email);
  if (!root) return NextResponse.json({ error: "Partner not found" }, { status: 404 });

  let partnerId = "";
  try {
    const body = bodySchema.parse(await req.json());
    partnerId = (body.partnerId || "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!partnerId || partnerId === root.id) {
    const res = NextResponse.json({ activePartnerId: root.id, isCountryCabinet: false });
    res.cookies.set(ACTIVE_CABINET_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  }

  const approved = await listCountryCabinetsForParent(root.id);
  const match = approved.find(
    (row) => row.status === "APPROVED" && row.childPartnerId === partnerId,
  );
  if (!match) {
    return NextResponse.json({ error: "Cabinet not found" }, { status: 404 });
  }

  try {
    const child = await prisma.partner.findUnique({
      where: { id: partnerId },
      select: { id: true, status: true, parentPartnerId: true },
    });
    if (!child || child.parentPartnerId !== root.id || !partnerCanAccessPortal(child.status)) {
      return NextResponse.json({ error: "Cabinet not active" }, { status: 403 });
    }
  } catch (error) {
    if (!isDbOfflineError(error)) throw error;
  }

  const res = NextResponse.json({
    activePartnerId: partnerId,
    isCountryCabinet: true,
    countryIso2: match.countryIso2,
  });
  res.cookies.set(ACTIVE_CABINET_COOKIE, partnerId, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
