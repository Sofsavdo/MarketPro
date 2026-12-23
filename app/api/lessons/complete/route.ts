import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { completeLesson } from "@/lib/lms/access";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    courseId?: unknown;
    lessonId?: unknown;
  } | null;
  if (typeof body?.courseId !== "string" || typeof body.lessonId !== "string") {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const { courseId, lessonId } = body;

  try {
    const nextLessonId = await completeLesson(user.id, courseId, lessonId);
    return NextResponse.json({ nextLessonId });
  } catch (error) {
    if (error instanceof Error && error.message === "course_access_required") {
      return NextResponse.json({ error: "course_access_required" }, { status: 403 });
    }
    const message = error instanceof Error ? error.message : "progress_save_failed";
    const status = message === "lesson_not_in_course" ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
