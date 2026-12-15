import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/sessions";
import { getAdminModerationUnread } from "@/lib/server/admin-moderation-unread";

export async function GET() {
  const session = await getAdminSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const data = await getAdminModerationUnread();
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
