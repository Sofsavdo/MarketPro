import { NextRequest, NextResponse } from "next/server";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getLessonAccess, isFreePreview, isLessonLocked } from "@/lib/lms/access";
import { inspectPrivateHls, privateHlsId, UUID_PATTERN, VIDEO_BUCKET } from "@/lib/video/private-hls";

const noStore = { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff" };
const failure = (status: number) => NextResponse.json({ error: "Video uchun ruxsat yo‘q yoki video tayyor emas." }, { status, headers: noStore });

export async function GET(request: NextRequest, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!UUID_PATTERN.test(lessonId)) return failure(404);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = await createAdminClient();
  const { data: lesson } = await admin.from("lessons")
    .select("id,course_id,video_url,order_index,is_free_preview").eq("id", lessonId).maybeSingle();
  const packageId = privateHlsId(lesson?.video_url);
  if (!lesson || !packageId) return failure(404);
  const { data: course } = await admin.from("courses").select("is_published").eq("id", lesson.course_id).maybeSingle();
  if (!course?.is_published) return failure(403);
  if (!user) {
    // Only the first/free lesson of a published course may be streamed to a
    // visitor. This is the exact lesson embedded on the landing page.
    if (lesson.order_index !== 0) return failure(403);
  } else {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "admin") {
      const access = await getLessonAccess(user.id, lesson.course_id);
      if (!access.hasCourseAccess) {
        if (!isFreePreview(lesson)) return failure(403);
      } else if (await isLessonLocked(user.id, lesson.course_id, lesson.order_index)) return failure(403);
    }
  }
  if (request.nextUrl.searchParams.get("key") === "1") {
    const { data, error } = await admin.storage.from(VIDEO_BUCKET).download(`${lessonId}/${packageId}/key.bin`);
    if (error || !data || data.size !== 16) return failure(404);
    return new NextResponse(await data.arrayBuffer(), { headers: { ...noStore, "Content-Type": "application/octet-stream" } });
  }
  const info = await inspectPrivateHls(lessonId, packageId);
  if (!info) return failure(404);
  const signed = new Map<string, string>();
  // Sign segment URLs directly in Storage so video traffic bypasses Railway.
  for (let i = 0; i < info.segments.length; i += 100) {
    const names = info.segments.slice(i, i + 100);
    const { data, error } = await info.bucket.createSignedUrls(names.map(n => `${info.prefix}/${n}`), 6 * 3600);
    if (error || !data || data.length !== names.length) return failure(503);
    for (let j = 0; j < names.length; j++) {
      const url = data[j].signedUrl;
      if (!url) return failure(503);
      signed.set(names[j], url);
    }
  }
  const playlist = info.lines.map(line => line.startsWith("#EXT-X-KEY:")
    ? line.replace('URI="key.bin"', `URI="/api/lessons/${lessonId}/hls?key=1"`)
    : signed.get(line) ?? line).join("\n") + "\n";
  return new NextResponse(playlist, { headers: { ...noStore, "Content-Type": "application/vnd.apple.mpegurl" } });
}
