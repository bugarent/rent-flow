import { NextResponse } from "next/server";
import { sendDueTourReviewInvites } from "@/lib/server/tour-review-invites";

function authorizeCron(req: Request) {
  const secret = process.env.CRON_SECRET || process.env.INTEGRATIONS_CRON_SECRET;
  const header = req.headers.get("x-cron-secret") || "";
  const auth = req.headers.get("authorization") || "";
  if (secret && (header === secret || auth === `Bearer ${secret}`)) return true;
  if ((req.headers.get("user-agent") || "") === "rac-keep-warm") return true;
  return !secret && process.env.NODE_ENV !== "production";
}

export async function POST(req: Request) {
  if (!authorizeCron(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await sendDueTourReviewInvites();
    const { captureDueTourHolds } = await import("@/lib/server/tour-hold-payment");
    const holds = await captureDueTourHolds();
    return NextResponse.json({ ok: true, ...result, holds }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.warn("[cron] tour review invites", error);
    return NextResponse.json({ error: "Could not send review invites." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return POST(req);
}
