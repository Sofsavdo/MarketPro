import { createClient, createAdminClient } from "@/lib/supabase/server";
import type { AccessLevel } from "@/lib/supabase/types";
import { todayInTashkent } from "@/lib/utils";

export interface LessonAccess {
  hasCourseAccess: boolean;
  /**
   * "start" via a bare subscription = video + community only, no live, no
   * mentor. "start"/"standard"/"pro" via a direct course purchase = that
   * tariff, for life, for this course (see courses.price_start in
   * schema.sql for what each unlocks). null = no access at all. A user can
   * hold subscription "start" on every course while also holding a
   * purchased tier on the one or two they've bought outright — this
   * reflects the *best* access they have for THIS course, so a purchase
   * always wins over a bare subscription.
   */
  accessLevel: AccessLevel | null;
  source: "subscription" | "purchase" | "none";
}

/**
 * Whether the current user can access `courseId` at all — via an active
 * subscription ("start" access, covers every course) or a direct one-time
 * purchase (enrollment, start/standard/pro tariff) of that specific
 * course. A purchase always wins: buying the course grants that lifetime
 * tier regardless of whether the subscription later lapses.
 */
export async function getLessonAccess(
  userId: string | null,
  courseId: string,
): Promise<LessonAccess> {
  if (!userId) {
    return { hasCourseAccess: false, accessLevel: null, source: "none" };
  }

  const supabase = await createClient();

  // These reads do not depend on each other. Run them together so a signed-in
  // course page pays one database round trip instead of two.
  const [{ data: enrollment }, { data: subscription }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("tier")
      .eq("user_id", userId)
      .eq("course_id", courseId)
      .maybeSingle(),
    supabase
      .from("subscriptions")
      .select("status, current_period_end")
      .eq("user_id", userId)
      .eq("status", "active")
      .gt("current_period_end", new Date().toISOString())
      .order("current_period_end", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (enrollment) {
    if (await hasOverdueInstallment(userId, courseId)) {
      return { hasCourseAccess: false, accessLevel: null, source: "none" };
    }
    return { hasCourseAccess: true, accessLevel: enrollment.tier, source: "purchase" };
  }

  if (subscription) {
    return { hasCourseAccess: true, accessLevel: "start", source: "subscription" };
  }

  return { hasCourseAccess: false, accessLevel: null, source: "none" };
}

/**
 * Business plan §9.7 (Cash Flow Himoyasi): if a student is on an
 * installment plan and misses a due date, access is suspended until they
 * catch up — checked live against `due_date`, no cron needed.
 */
async function hasOverdueInstallment(userId: string, courseId: string): Promise<boolean> {
  const supabase = await createClient();

  const { data: plan } = await supabase
    .from("installment_plans")
    .select("id")
    .eq("user_id", userId)
    .eq("course_id", courseId)
    .maybeSingle();

  if (!plan) return false;

  const { count } = await supabase
    .from("installment_payments")
    .select("id", { count: "exact", head: true })
    .eq("plan_id", plan.id)
    .eq("status", "pending")
    .lt("due_date", new Date().toISOString());

  return !!count && count > 0;
}

/**
 * Whether a lesson is open for free preview to someone with no course
 * access at all. The very first lesson of a course (order_index 0) is
 * always free to watch, regardless of the `is_free_preview` flag — a
 * course must always have something visible to hook an unregistered
 * visitor, and requiring an admin to remember to check that box on the
 * opening lesson is an easy way to accidentally lock a whole course.
 */
export function isFreePreview(lesson: { order_index: number; is_free_preview: boolean }): boolean {
  return lesson.order_index === 0 || lesson.is_free_preview;
}

/**
 * A lesson is locked when the user lacks course access, or when the
 * immediately preceding lesson (order_index - 1) within the same course
 * has not been completed yet. The first lesson of a course (order_index 0)
 * and any lesson flagged `is_free_preview` are always unlocked for preview,
 * though the video/content itself is still gated by `hasCourseAccess` in
 * the page that renders it.
 */
export async function isLessonLocked(
  userId: string | null,
  courseId: string,
  orderIndex: number,
): Promise<boolean> {
  if (orderIndex === 0) return false;

  if (!userId) return true;

  const supabase = await createClient();

  const { data: currentLesson } = await supabase
    .from("lessons").select("id").eq("course_id", courseId)
    .eq("order_index", orderIndex).maybeSingle();
  if (currentLesson) {
    const { data: currentProgress } = await supabase.from("user_progress")
      .select("completed").eq("user_id", userId).eq("lesson_id", currentLesson.id).maybeSingle();
    if (currentProgress?.completed) return false;
  }

  const { data: previousLesson } = await supabase
    .from("lessons")
    .select("id")
    .eq("course_id", courseId)
    .eq("order_index", orderIndex - 1)
    .maybeSingle();

  if (!previousLesson) return false;

  const { data: progress } = await supabase
    .from("user_progress")
    .select("completed, quiz_passed")
    .eq("user_id", userId)
    .eq("lesson_id", previousLesson.id)
    .maybeSingle();

  if (!progress?.completed) return true;

  // If the previous lesson carries a quiz, it must be passed too.
  const { count: questionCount } = await supabase
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", previousLesson.id);

  // Existing completions from before a quiz was added have a null result.
  // New completions still require a passed quiz in completeLesson().
  if (questionCount && questionCount > 0 && progress.quiz_passed === false) {
    return true;
  }

  return false;
}

/**
 * Computes lock states for a course curriculum with two batched reads instead
 * of running isLessonLocked() for every lesson (which costs up to three reads
 * per lesson). The ordering and quiz rules intentionally match
 * isLessonLocked(), which remains the single-lesson guard used by mutations.
 */
export async function getLessonLockStates(
  userId: string,
  courseId: string,
  lessons: Array<{ id: string; order_index: number }>,
): Promise<Map<string, boolean>> {
  const lockStates = new Map(lessons.map((lesson) => [lesson.id, lesson.order_index !== 0]));
  if (!lessons.length) return lockStates;

  const supabase = await createClient();
  const lessonIds = lessons.map((lesson) => lesson.id);
  const [{ data: progressRows }, { data: quizRows }] = await Promise.all([
    supabase
      .from("user_progress")
      .select("lesson_id, completed, quiz_passed")
      .eq("user_id", userId)
      .in("lesson_id", lessonIds),
    supabase.from("quiz_questions").select("lesson_id").in("lesson_id", lessonIds),
  ]);

  const lessonByOrder = new Map(lessons.map((lesson) => [lesson.order_index, lesson]));
  const progressByLesson = new Map((progressRows ?? []).map((row) => [row.lesson_id, row]));
  const lessonsWithQuiz = new Set((quizRows ?? []).map((row) => row.lesson_id));

  for (const lesson of lessons) {
    if (progressByLesson.get(lesson.id)?.completed) {
      lockStates.set(lesson.id, false);
      continue;
    }
    if (lesson.order_index === 0) {
      lockStates.set(lesson.id, false);
      continue;
    }

    const previousLesson = lessonByOrder.get(lesson.order_index - 1);
    if (!previousLesson) {
      lockStates.set(lesson.id, false);
      continue;
    }

    const previousProgress = progressByLesson.get(previousLesson.id);
    const locked =
      !previousProgress?.completed ||
      (lessonsWithQuiz.has(previousLesson.id) && previousProgress.quiz_passed === false);
    lockStates.set(lesson.id, locked);
  }

  return lockStates;
}

/**
 * Marks a lesson complete for the user and returns the id of the next
 * lesson in the course (if any), so the UI can navigate/unlock it.
 *
 * Does NOT take a `quizPassed` flag from the caller — a client could send
 * whatever value it likes. Instead it reads whatever
 * POST /api/lessons/quiz/submit already recorded server-side for this
 * lesson, and refuses to complete a lesson whose quiz hasn't actually been
 * passed yet.
 */
export async function completeLesson(userId: string, courseId: string, lessonId: string) {
  const supabase = await createClient();
  const access = await getLessonAccess(userId, courseId);
  if (!access.hasCourseAccess) throw new Error("course_access_required");

  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, course_id, order_index")
    .eq("id", lessonId)
    .eq("course_id", courseId)
    .maybeSingle();
  if (!lesson) throw new Error("lesson_not_in_course");
  if (await isLessonLocked(userId, courseId, lesson.order_index)) {
    throw new Error("lesson_locked");
  }

  const { count: questionCount } = await supabase
    .from("quiz_questions")
    .select("id", { count: "exact", head: true })
    .eq("lesson_id", lessonId);

  const { data: existingProgress } = await supabase
    .from("user_progress")
    .select("quiz_passed")
    .eq("user_id", userId)
    .eq("lesson_id", lessonId)
    .maybeSingle();

  const hasQuiz = !!questionCount && questionCount > 0;
  if (hasQuiz && !existingProgress?.quiz_passed) {
    throw new Error("quiz_not_passed");
  }

  const admin = await createAdminClient();
  const { error } = await admin.from("user_progress").upsert(
    {
      user_id: userId,
      course_id: courseId,
      lesson_id: lessonId,
      completed: true,
      quiz_passed: hasQuiz ? true : null,
      completed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,lesson_id" },
  );
  if (error) throw new Error("progress_save_failed");

  await bumpStreak(userId);

  const { data: current } = await supabase
    .from("lessons")
    .select("order_index")
    .eq("id", lessonId)
    .single();

  if (!current) return null;

  const { data: next } = await supabase
    .from("lessons")
    .select("id")
    .eq("course_id", courseId)
    .eq("order_index", current.order_index + 1)
    .maybeSingle();

  return next?.id ?? null;
}

/**
 * Daily-activity streak (audit §6): finishing a lesson today extends
 * yesterday's streak by one, starts a fresh streak of one if the last
 * active day was earlier than that, and is a no-op if today was already
 * counted (so completing three lessons in one sitting doesn't triple-count
 * it).
 */
async function bumpStreak(userId: string) {
  // current_streak/longest_streak/last_active_date are system-managed —
  // deliberately left out of the column grant that lets a logged-in user
  // update their own profile (see schema.sql), so this has to go through
  // the service-role client rather than the caller's own session.
  const admin = await createAdminClient();

  const { data: profile } = await admin
    .from("profiles")
    .select("current_streak, longest_streak, last_active_date")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return;

  const today = todayInTashkent();
  if (profile.last_active_date === today) return;

  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Tashkent",
  });

  const newStreak = profile.last_active_date === yesterday ? profile.current_streak + 1 : 1;

  await admin
    .from("profiles")
    .update({
      current_streak: newStreak,
      longest_streak: Math.max(newStreak, profile.longest_streak),
      last_active_date: today,
    })
    .eq("id", userId);
}
