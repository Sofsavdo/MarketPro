import { createAdminClient } from "@/lib/supabase/server";

/** Keep the public sale state in step with the same material checks as checkout. */
export async function isCourseReadyForSale(courseId: string) {
  const admin = await createAdminClient();
  const { data: lessons, error: lessonsError } = await admin
    .from("lessons")
    .select("id, bunny_video_id, content_uz, content_ru, content_en")
    .eq("course_id", courseId);
  if (lessonsError || !lessons?.length) return false;

  const { data: materials, error: materialsError } = await admin
    .from("lesson_materials")
    .select("lesson_id")
    .in("lesson_id", lessons.map((lesson) => lesson.id));
  if (materialsError) return false;

  const lessonsWithMaterials = new Set((materials ?? []).map((material) => material.lesson_id));
  return lessons.every((lesson) =>
    Boolean(lesson.bunny_video_id) ||
    [lesson.content_uz, lesson.content_ru, lesson.content_en].some(
      (content) => typeof content === "string" && content.trim().length > 0,
    ) ||
    lessonsWithMaterials.has(lesson.id),
  );
}
