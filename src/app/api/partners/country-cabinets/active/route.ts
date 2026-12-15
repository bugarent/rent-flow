import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { ACTIVE_CABINET_COOKIE } from "@/lib/partners/active-cabinet-cookie";
import { resolveRootPartner } from "@/lib/server/active-partner";
import { listCountryCabinetsForParent } from "@/lib/server/partner-country-cabinets-store";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  /** Root cabinet when empty/null; otherwise approved child partner id. */
  partnerId: z.string().trim().nullable().optional(),
});

function cabinetCookie(res: NextResponse, partnerId: string | null) {
  if (!partnerId) {
    res.cookies.set(ACTIVE_CABINET_COOKIE, "", { path: "/", maxAge: 0 });
    return;
  }
  // Session cookie only — a new login / browser session always opens the main country.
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

  let partnerId = "";
  try {
    const body = bodySchema.parse(await req.json());
    partnerId = (body.partnerId || "").trim();
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  if (!partnerId || partnerId === root.id) {
    const res = NextResponse.json({ activePartnerId: root.id, isCountryCabinet: false });
    cabinetCookie(res, null);
    return res;
  }

  // Trust the approved country-cabinet store — avoid a slow Prisma round-trip on every switch.
  const approved = await listCountryCabinetsForParent(root.id);
  const match = approved.find(
    (row) => row.status === "APPROVED" && row.childPartnerId === partnerId,
  );
  if (!match?.childPartnerId) {
    return NextResponse.json({ error: "Cabinet not found" }, { status: 404 });
  }

  const res = NextResponse.json({
    activePartnerId: partnerId,
    isCountryCabinet: true,
    countryIso2: match.countryIso2,
  });
  cabinetCookie(res, partnerId);
  return res;
}
