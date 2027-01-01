import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/server";
import type { Locale } from "@/i18n/routing";

export const PUBLIC_COURSE_CATALOG_TAG = "public-course-catalog";
export const PUBLIC_COURSE_MATERIALS_TAG = "public-course-materials";

/** Public catalog: only courses the admin has published are visible. */
const getCachedPublishedCourses = unstable_cache(async () => {
  const supabase = await createPublicClient();
  const { data } = await supabase
    .from("courses")
    .select("*")
    .eq("is_published", true)
    .order("order_index", { ascending: true });
  return data ?? [];
}, ["published-courses"], { revalidate: 300, tags: [PUBLIC_COURSE_CATALOG_TAG] });

export async function getPublishedCourses() {
  return getCachedPublishedCourses();
}

// Metadata and the course page both need the same row during one render.
// React's request-scoped cache avoids issuing that identical Supabase query
// twice without making user-specific data persistent between requests.
export const getCourseBySlug = cache(async (slug: string) => {
  const getCachedCourse = unstable_cache(
    async () => {
      const supabase = await createPublicClient();
      const { data } = await supabase
        .from("courses")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      return data;
    },
    ["course-by-slug", slug],
    { revalidate: 300, tags: [PUBLIC_COURSE_CATALOG_TAG] },
  );
  return getCachedCourse();
});

export async function getCourseModulesWithLessons(courseId: string) {
  const getCachedCourseModules = unstable_cache(
    async () => {
      const supabase = await createPublicClient();
      const [modulesResult, lessonsResult] = await Promise.all([
        supabase
          .from("modules")
          .select("id, title_uz, title_ru, title_en, order_index")
          .eq("course_id", courseId)
          .order("order_index", { ascending: true }),
        // The page needs lesson labels, thumbnails, preview flags and ordering.
        // Do not fetch video URLs/content for the public curriculum preview.
        supabase
          .from("lessons")
          .select("id, course_id, module_id, title_uz, title_ru, title_en, thumbnail_url, order_index, is_free_preview")
          .eq("course_id", courseId)
          .order("order_index", { ascending: true }),
      ]);

      // Keep published lessons visible if a live database is missing the
      // optional thumbnail migration. Once deployed, the full query above
      // returns thumbnails; before that, retry the small curriculum query.
      let lessons = lessonsResult.data;
      if (lessonsResult.error) {
        const fallback = await supabase
          .from("lessons")
          .select("id, course_id, module_id, title_uz, title_ru, title_en, order_index, is_free_preview")
          .eq("course_id", courseId)
          .order("order_index", { ascending: true });
        lessons = fallback.data?.map((lesson) => ({ ...lesson, thumbnail_url: null })) ?? null;
      }

      return (modulesResult.data ?? []).map((mod) => ({
        ...mod,
        lessons: (lessons ?? []).filter((lesson) => lesson.module_id === mod.id),
      }));
    },
    ["course-modules-with-lessons", courseId],
    { revalidate: 300, tags: [PUBLIC_COURSE_MATERIALS_TAG] },
  );
  return getCachedCourseModules();
}

export function localizedField<T extends Record<string, unknown>>(
  row: T,
  field: string,
  locale: Locale,
) {
  return (row[`${field}_${locale}`] ?? row[`${field}_uz`]) as string;
}

export function localizedCourseDescription<T extends Record<string, unknown> & { slug?: string }>(
  course: T,
  locale: Locale,
) {
  if (locale === "uz" && course.slug === "uzum-market") {
    return "Qaysi mahsulotni sotish va narxini qanday belgilash kerak? Uzum Market’da do‘kon ochish, mahsulotni joylash va savdoni boshlashni amaliy video darslarda o‘rganing. Darslar modullar va mavzular bo‘yicha quyida jamlangan.";
  }
  return localizedField(course, "description", locale);
}
