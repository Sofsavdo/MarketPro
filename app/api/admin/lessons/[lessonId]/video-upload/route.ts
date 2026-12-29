import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createBunnyVideo, getBunnyUploadAuth } from "@/lib/video/bunny";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Creates the Bunny Stream video object up front and hands the browser
 * everything it needs to resume-upload the file directly to Bunny's TUS
 * endpoint — the file itself never passes through this server, so a large
 * lesson video isn't bounded by a Next.js request body limit.
 *
 * Deliberately does NOT write bunny_video_id to the lesson row yet — that
 * only happens once the upload actually finishes (see finalizeLessonVideo,
 * called from the client's onSuccess). Writing it here would mark the
 * lesson as "has a video" the moment upload starts, so a failed/abandoned
 * upload would leave the admin panel showing a broken, unplayable preview
 * with no direct way to retry short of first deleting it.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ lessonId: string }> }) {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { lessonId } = await params;
  let title: unknown;
  try {
    ({ title } = await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  const admin = await createAdminClient();
  const { data: lesson, error: lessonError } = await admin.from("lessons").select("id").eq("id", lessonId).maybeSingle();
  if (lessonError || !lesson) {
    return NextResponse.json({ error: "lesson_not_found" }, { status: 404 });
  }

  try {
    const cleanTitle = typeof title === "string" ? title.trim().slice(0, 180) : "";
    const videoId = await createBunnyVideo(cleanTitle || "Dars videosi");
    const { libraryId, expire, signature } = getBunnyUploadAuth(videoId);

    return NextResponse.json({ videoId, libraryId, expire, signature }, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const notConfigured = /BUNNY_STREAM_(?:LIBRARY_ID|API_KEY) sozlanmagan/.test(message);
    return NextResponse.json(
      { error: notConfigured ? "bunny_not_configured" : "bunny_upload_setup_failed" },
      { status: notConfigured ? 503 : 502 },
    );
  }
}
