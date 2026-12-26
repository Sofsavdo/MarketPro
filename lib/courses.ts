import { cache } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import type { Locale } from "@/i18n/routing";

/** Public catalog: only courses the admin has published are visible. */
export async function getPublishedCourses() {
  const supabase = await createPublicClient();
  const { data } = await supabase
    .from("courses")
    .select("*")
    .eq("is_published", true)
    .order("order_index", { ascending: true });
  return data ?? [];
}

// Metadata and the course page both need the same row during one render.
// React's request-scoped cache avoids issuing that identical Supabase query
// twice without making user-specific data persistent between requests.
export const getCourseBySlug = cache(async (slug: string) => {
  const supabase = await createPublicClient();
  const { data } = await supabase
    .from("courses")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  return data;
});

export async function getCourseModulesWithLessons(courseId: string) {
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
      .select("id, course_id, module_id, title_uz, title_ru, title_en, thumbnail_url, order_index, is_free_preview")
      .eq("course_id", courseId)
      .order("order_index", { ascending: true }),
  ]);

  return (modules ?? []).map((mod) => ({
    ...mod,
    lessons: (lessons ?? []).filter((l) => l.module_id === mod.id),
  }));
}

export function localizedField<T extends Record<string, unknown>>(
  row: T,
  field: string,
  locale: Locale,
) {
  return (row[`${field}_${locale}`] ?? row[`${field}_uz`]) as string;
}
