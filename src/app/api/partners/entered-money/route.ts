import { NextResponse } from "next/server";
import { requirePartnerApi } from "@/lib/auth/sessions";
import { parseEnteredMoneyMap } from "@/lib/partners/entered-money";
import { resolveRootPartner } from "@/lib/server/active-partner";
import { mergePartnerEnteredMoney, readPartnerEnteredMoney } from "@/lib/server/partner-entered-money-store";

const headers = { "Cache-Control": "no-store" };

async function ownerId() {
  const session = await requirePartnerApi();
  if (!session) return null;
  const root = await resolveRootPartner(session.user.id, session.user.email);
  return root?.id || session.user.id;
}

export async function GET() {
  try {
    const id = await ownerId();
    if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return NextResponse.json({ entries: await readPartnerEnteredMoney(id) }, { headers });
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const id = await ownerId();
    if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = (await request.json().catch(() => null)) as { entries?: unknown } | null;
    const patch = parseEnteredMoneyMap(body?.entries);
    if (!Object.keys(patch).length) return NextResponse.json({ ok: true }, { headers });
    return NextResponse.json({ entries: await mergePartnerEnteredMoney(id, patch) }, { headers });
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
}
