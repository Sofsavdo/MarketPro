"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { inspectPrivateHls, UUID_PATTERN } from "@/lib/video/private-hls";
import { PUBLIC_COURSE_MATERIALS_TAG } from "@/lib/courses";

export async function finalizePrivateHls(lessonId: string, packageId: string) {
  await requireAdmin();
  if (!UUID_PATTERN.test(lessonId) || !UUID_PATTERN.test(packageId)) throw new Error("Video identifikatori noto‘g‘ri.");
  const admin = await createAdminClient();
  const { data: lesson } = await admin.from("lessons").select("id,course_id").eq("id", lessonId).maybeSingle();
  if (!lesson) throw new Error("Dars topilmadi.");
  const info = await inspectPrivateHls(lessonId, packageId);
  if (!info) throw new Error("HLS ro‘yxati topilmadi yoki formati noto‘g‘ri.");
  const { data: key, error: keyError } = await info.bucket.download(`${info.prefix}/key.bin`);
  if (keyError || !key || key.size !== 16) throw new Error("Video kaliti topilmadi.");
  const names = new Set<string>();
  for (let offset = 0; offset < 2100; offset += 1000) {
    const { data, error } = await info.bucket.list(info.prefix, { limit: 1000, offset });
    if (error || !data) throw new Error("Video qismlarini tekshirib bo‘lmadi.");
    data.forEach(f => names.add(f.name));
    if (data.length < 1000) break;
  }
  if (info.segments.some(s => !names.has(s))) throw new Error("Video qismlaridan biri yuklanmagan.");
  const { error } = await admin.from("lessons").update({ video_url: `hls:${packageId}` }).eq("id", lessonId);
  if (error) throw new Error("Videoni darsga biriktirib bo‘lmadi.");
  updateTag(`course-sale-readiness-${lesson.course_id}`);
  updateTag(PUBLIC_COURSE_MATERIALS_TAG);
  revalidatePath(`/admin/lessons/${lessonId}`);
}
