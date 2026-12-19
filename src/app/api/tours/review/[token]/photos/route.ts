import { NextResponse } from "next/server";
import { persistUploadedFile } from "@/lib/server/persist-upload";
import { encodeTourPhoto } from "@/lib/tours/tour-photo-encode";
import { assertTourReviewInviteOpen } from "@/lib/server/tour-review-invites";
import { TourReviewError } from "@/lib/server/tour-reviews-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"]);

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  try {
    await assertTourReviewInviteOpen(token);
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Image file is required" }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "Image must be under 8MB" }, { status: 400 });
    }
    if (file.type && !ALLOWED.has(file.type)) {
      return NextResponse.json({ error: "Use a JPG, PNG, WebP, or GIF image" }, { status: 400 });
    }
    const raw = Buffer.from(await file.arrayBuffer());
    const encoded = await encodeTourPhoto(raw);
    const bytes = encoded || raw;
    const ext = encoded ? ".avif" : ".jpg";
    const contentType = encoded ? "image/avif" : file.type || "image/jpeg";
    const filename = `${token.slice(0, 12)}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    await persistUploadedFile(["tour-review-photos", filename], bytes, contentType);
    return NextResponse.json({ url: `/uploads/tour-review-photos/${filename}` });
  } catch (error) {
    if (error instanceof TourReviewError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.warn("[tour-reviews] photo upload failed", error);
    return NextResponse.json({ error: "Could not save the image" }, { status: 500 });
  }
}
