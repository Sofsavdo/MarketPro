import { unstable_cache, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { isBunnyVideoPlayable } from "@/lib/video/bunny";
import { privateHlsId, isPrivateHlsPlayable } from "@/lib/video/private-hls";

export type CourseSaleReadiness = {
  ready: boolean;
  totalLessons: number;
  readyLessons: number;
  missingLessons: Array<{ id: string; title: string }>;
  lookupFailed: boolean;
};

const readinessTag = (courseId: string) => `course-sale-readiness-${courseId}`;

async function fetchCourseSaleReadiness(courseId: string): Promise<CourseSaleReadiness> {
  const admin = await createAdminClient();
  const { data: course, error: courseError } = await admin
    .from("courses").select("slug").eq("id", courseId).maybeSingle();
  if (courseError || !course) {
    return { ready: false, totalLessons: 0, readyLessons: 0, missingLessons: [], lookupFailed: true };
  }
  const { data: lessons, error: lessonsError } = await admin
    .from("lessons")
    .select("id, title_uz, bunny_video_id, video_url, content_uz")
    .eq("course_id", courseId)
    .order("order_index", { ascending: true });

  if (lessonsError) {
    return { ready: false, totalLessons: 0, readyLessons: 0, missingLessons: [], lookupFailed: true };
  }
  if (!lessons?.length) {
    return { ready: false, totalLessons: 0, readyLessons: 0, missingLessons: [], lookupFailed: false };
  }

  const { data: materials, error: materialsError } = await admin
    .from("lesson_materials")
    .select("lesson_id, file_url")
    .in("lesson_id", lessons.map((lesson) => lesson.id));
  if (materialsError) {
    return { ready: false, totalLessons: lessons.length, readyLessons: 0, missingLessons: [], lookupFailed: true };
  }

  const lessonsWithMaterials = new Set(
    (materials ?? [])
      .filter((material) => typeof material.file_url === "string" && material.file_url.trim().length > 0)
      .map((material) => material.lesson_id),
  );
  const isLessonReady = (lesson: (typeof lessons)[number]) =>
    course.slug === "uzum-market" ? Boolean(privateHlsId(lesson.video_url) || lesson.bunny_video_id?.trim()) :
    Boolean(privateHlsId(lesson.video_url)) ||
    Boolean(lesson.bunny_video_id?.trim()) ||
    (typeof lesson.content_uz === "string" && lesson.content_uz.trim().length > 0) ||
    lessonsWithMaterials.has(lesson.id);

  const missingLessons = lessons
    .filter((lesson) => !isLessonReady(lesson))
    .map((lesson) => ({ id: lesson.id, title: lesson.title_uz || "Nomsiz dars" }));
  // Only contact Bunny once all videos have been attached. The cached
  // readiness result also limits external requests during checkout.
  if (course.slug === "uzum-market" && missingLessons.length === 0) {
    for (let i = 0; i < lessons.length; i += 4) {
      const batch = lessons.slice(i, i + 4);
      const playable = await Promise.all(batch.map(l => {
        const packageId = privateHlsId(l.video_url);
        return packageId ? isPrivateHlsPlayable(l.id, packageId) : isBunnyVideoPlayable(l.bunny_video_id!);
      }));
      batch.forEach((lesson, index) => {
        if (!playable[index]) missingLessons.push({ id: lesson.id, title: lesson.title_uz || "Nomsiz dars" });
      });
    }
  }
  return {
    ready: missingLessons.length === 0,
    totalLessons: lessons.length,
    readyLessons: lessons.length - missingLessons.length,
    missingLessons,
    lookupFailed: false,
  };
}

export async function getCourseSaleReadiness(courseId: string) {
  return unstable_cache(
    () => fetchCourseSaleReadiness(courseId),
    ["course-sale-readiness", courseId],
    { revalidate: 60, tags: [readinessTag(courseId)] },
  )();
}

/** Keep the home page, offer API and payment guard on the same readiness rule. */
export async function isCourseReadyForSale(courseId: string) {
  return (await getCourseSaleReadiness(courseId)).ready;
}

/** Called by lesson and material admin actions after a change. */
export function invalidateCourseSaleReadiness(courseId: string) {
  updateTag(readinessTag(courseId));
}
