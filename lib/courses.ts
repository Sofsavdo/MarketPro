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
      const [{ data: modules }, { data: lessons }] = await Promise.all([
        supabase
          .from("modules")
          .select("id, title_uz, title_ru, title_en, order_index")
          .eq("course_id", courseId)
          .order("order_index", { ascending: true }),
        // The page needs lesson labels, thumbnails, preview flags and ordering.
        // Do not fetch video URLs/content for the public curriculum preview.
        supabase
          .from("lessons")
          // Keep the public curriculum query compatible with databases that
          // do not have the optional thumbnail_url column yet. Selecting a
          // missing PostgREST column fails the whole query and hides every
          // lesson on the landing and course pages.
          .select("id, course_id, module_id, title_uz, title_ru, title_en, order_index, is_free_preview")
          .eq("course_id", courseId)
          .order("order_index", { ascending: true }),
      ]);

      return (modules ?? []).map((mod) => ({
        ...mod,
        lessons: (lessons ?? [])
          .filter((lesson) => lesson.module_id === mod.id)
          .map((lesson) => ({ ...lesson, thumbnail_url: null as string | null })),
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
