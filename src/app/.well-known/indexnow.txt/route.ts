import { NextResponse } from "next/server";

/** Hosts the IndexNow ownership key for Bing/Yandex/partners. */
export async function GET() {
  const key = String(process.env.INDEXNOW_KEY || "").trim();
  if (!key) {
    return new NextResponse("INDEXNOW_KEY not configured", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  return new NextResponse(key, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
