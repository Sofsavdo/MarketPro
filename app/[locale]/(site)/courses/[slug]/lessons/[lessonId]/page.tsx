import { notFound } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { getCourseBySlug, localizedField } from "@/lib/courses";
import { getLessonAccess, getLessonLockStates, isFreePreview } from "@/lib/lms/access";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import type { Locale } from "@/i18n/routing";
import { LessonPlayer } from "@/components/course/lesson-player";
import { getBunnyEmbedUrlSafe } from "@/lib/video/bunny";
import { privateHlsId } from "@/lib/video/private-hls";
import { LessonComments } from "@/components/course/lesson-comments";
import { submitLessonComment } from "@/lib/lms/reviews-actions";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string; lessonId: string }>;
}) {
  const { slug, lessonId } = await params;
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;

  const [course, launchSettings, authContext] = await Promise.all([
    getCourseBySlug(slug),
    getAcademyLaunchSettings(),
    (async () => {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      return { supabase, user };
    })(),
  ]);
  if (!course?.is_published) notFound();
  const { supabase, user } = authContext;

  const [lessonResult, access, navResult] = await Promise.all([
    supabase
      .from("lessons")
      .select("*")
      .eq("id", lessonId)
      .eq("course_id", course.id)
      .maybeSingle(),
    getLessonAccess(user?.id ?? null, course.id),
    supabase
      .from("lessons")
      .select("id, order_index, is_free_preview")
      .eq("course_id", course.id)
      .order("order_index", { ascending: true }),
  ]);
  const { data: lesson } = lessonResult;
  if (!lesson) notFound();
  // Sequential prev/next navigation: order_index is unique and continuous
  // across the whole course (spans module boundaries — see seed.sql), so a
  // single course read gives us both navigation and the batch lock check.
  const { data: navLessons } = navResult;
  const lockStates = user && access.hasCourseAccess
    ? await getLessonLockStates(user.id, course.id, navLessons ?? [])
    : null;
  // A free-preview lesson remains open without purchase; bought courses use
  // the same sequence/quiz rules as the curriculum view.
  const canPreview = user ? isFreePreview(lesson) : lesson.order_index === 0;
  const locked = access.hasCourseAccess
    ? (lockStates?.get(lesson.id) ?? false)
    : !canPreview;

  const [{ data: questions }, { data: progress }, { data: materials }, { data: commentRows }] =
    await Promise.all([
      user && !locked
        ? supabase
            .from("quiz_questions")
            .select("*")
            .eq("lesson_id", lesson.id)
            .order("order_index", { ascending: true })
        : Promise.resolve({ data: [] }),
      user && !locked
        ? supabase
            .from("user_progress")
            .select("completed, quiz_passed")
            .eq("user_id", user.id)
            .eq("lesson_id", lesson.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      user && !locked
        ? supabase
            .from("lesson_materials")
            .select("*")
            .eq("lesson_id", lesson.id)
            .order("order_index", { ascending: true })
        : Promise.resolve({ data: null }),
      user && !locked
        ? supabase
            .from("lesson_comments")
            .select("id, comment, created_at, user_id")
            .eq("lesson_id", lesson.id)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);

  const navIndex = (navLessons ?? []).findIndex((l) => l.id === lesson.id);
  const prevLesson = navIndex > 0 ? navLessons![navIndex - 1] : null;
  const nextLesson =
    navIndex >= 0 && navIndex < (navLessons?.length ?? 0) - 1 ? navLessons![navIndex + 1] : null;
  const nextLocked = nextLesson
    ? access.hasCourseAccess
      ? (lockStates?.get(nextLesson.id) ?? false)
      : user
        ? !isFreePreview(nextLesson)
        : nextLesson.order_index !== 0
    : false;
  const commenterIds = [...new Set((commentRows ?? []).map((c) => c.user_id))];
  const commenterAdmin = commenterIds.length ? await createAdminClient() : null;
  const { data: commenterProfiles } = commenterAdmin
    ? await commenterAdmin.from("profiles").select("id, full_name").in("id", commenterIds)
    : { data: [] };
  const commenterNameById = new Map((commenterProfiles ?? []).map((p) => [p.id, p.full_name]));
  const comments = (commentRows ?? []).map((c) => ({
    ...c,
    full_name: commenterNameById.get(c.user_id) ?? null,
  }));

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <Link
        href={`/courses/${course.slug}`}
        className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
      >
        <ChevronLeft className="h-4 w-4" /> {t("lesson.backToCourse")}
      </Link>

      <h1 className="mt-4 text-2xl font-bold text-white sm:text-3xl">
        {localizedField(lesson, "title", locale)}
      </h1>

      {locked ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/40 py-20 text-center">
          <Lock className="h-10 w-10 text-slate-500" />
          <p className="text-lg font-medium text-white">{t("lesson.locked")}</p>
          <p className="max-w-sm text-sm text-slate-400">{t("lesson.lockedDesc")}</p>
        </div>
      ) : (
        <LessonPlayer
          courseId={course.id}
          courseSlug={course.slug}
          lessonId={lesson.id}
          videoEmbedUrl={
            lesson.bunny_video_id ? (getBunnyEmbedUrlSafe(lesson.bunny_video_id) ?? undefined) : undefined
          }
          secureHlsUrl={privateHlsId(lesson.video_url) ? `/api/lessons/${lesson.id}/hls` : undefined}
          content={localizedField(lesson, "content", locale) ?? undefined}
          questions={(questions ?? []).map((q) => ({
            id: q.id,
            question: localizedField(q, "question", locale),
            options: (q[`options_${locale}` as keyof typeof q] ??
              q.options_uz) as string[],
          }))}
          alreadyCompleted={!!progress?.completed}
          quizAlreadyPassed={!!progress?.quiz_passed}
          materials={(materials ?? []).map((m) => ({
            id: m.id,
            title: localizedField(m, "title", locale),
            fileUrl: m.file_url,
            fileType: m.file_type,
          }))}
          watermarkText={user ? `Izdosh · ${user.id.slice(0, 8)}` : undefined}
          prevLessonId={prevLesson?.id}
          nextLessonId={nextLesson?.id}
          nextLocked={nextLocked}
          hasCourseAccess={access.hasCourseAccess}
          previewOnly={!user}
        />
      )}

      {!locked && (
        <a href={launchSettings.supportTelegramUrl} target="_blank" rel="noopener noreferrer" className="mt-5 flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-4 transition hover:border-amber-400/40">
          <span><span className="block text-sm font-semibold text-white">{t("lesson.supportTitle")}</span><span className="mt-1 block text-xs text-slate-400">{t("lesson.supportDescription")}</span></span>
          <span className="shrink-0 text-sm font-semibold text-amber-400">{t("lesson.supportAction")}</span>
        </a>
      )}

      {!locked && user && (
        <LessonComments
          comments={comments}
          action={submitLessonComment.bind(
            null,
            lesson.id,
            `/courses/${course.slug}/lessons/${lesson.id}`,
          )}
          locale={locale}
        />
      )}
    </div>
  );
}
