import { redirect } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { createClient } from "@/lib/supabase/server";
import { localizedField } from "@/lib/courses";
import type { Locale } from "@/i18n/routing";
import { formatSom, formatDate } from "@/lib/utils";
import { PayInstallmentButton } from "@/components/course/pay-installment-button";
import { DownsellBanner } from "@/components/profile/downsell-banner";
import { ExpiryPopup } from "@/components/profile/expiry-popup";
import { TezCheckPaymentReturn } from "@/components/course/tezcheck-payment-return";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { AlertTriangle, Flame, Award, ImageOff, BookOpen, TrendingUp, Sparkles } from "lucide-react";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>;
}) {
  const { payment } = await searchParams;
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const [supabase, launchSettings] = await Promise.all([
    createClient(),
    getAcademyLaunchSettings(),
  ]);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [profileResult, subscriptionResult, enrollmentsResult, plansResult] = await Promise.all([
    supabase.from("profiles").select("full_name, current_streak").eq("id", user.id).maybeSingle(),
    supabase.from("subscriptions").select("status, current_period_end").eq("user_id", user.id)
      .eq("status", "active").gt("current_period_end", new Date().toISOString())
      .order("current_period_end", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("enrollments").select("course_id, tier").eq("user_id", user.id),
    supabase.from("installment_plans").select("id, course_id").eq("user_id", user.id),
  ]);
  const profile = profileResult.data;
  const subscription = subscriptionResult.data;
  const enrollments = enrollmentsResult.data;
  const purchasedTierByCourse = new Map((enrollments ?? []).map((e) => [e.course_id, e.tier]));

  // A subscription grants "start" access to every published course without
  // an enrollment row per course — so subscribers must see the full catalog
  // here (marked "start"), not "no courses yet", or their dashboard would
  // look broken despite paying for it. A course they *also* bought outright
  // shows its purchased tier instead, since that's the better access they
  // hold for it.
  const { data: subscriberCourses } = subscription
    ? await supabase
        .from("courses")
        .select("id")
        .eq("is_published", true)
        .order("order_index", { ascending: true })
    : { data: null };

  const courseAccess: { courseId: string; accessLevel: "start" | "standard" | "pro" }[] =
    subscription
      ? (subscriberCourses ?? []).map((c) => ({
          courseId: c.id,
          accessLevel: purchasedTierByCourse.get(c.id) ?? "start",
        }))
      : [...purchasedTierByCourse.entries()].map(([courseId, tier]) => ({
          courseId,
          accessLevel: tier,
        }));

  const courseIds = courseAccess.map((c) => c.courseId);

  const plans = plansResult.data;
  const planIds = plans?.map((p) => p.id) ?? [];
  const [enrolledCoursesResult, progressResult, lessonsResult, modulesResult, pendingInstallmentsResult] =
    await Promise.all([
      courseIds.length
        ? supabase.from("courses").select("*").in("id", courseIds)
        : Promise.resolve({ data: [] }),
      courseIds.length
        ? supabase.from("user_progress").select("lesson_id, course_id, completed").in("course_id", courseIds)
        : Promise.resolve({ data: [] }),
      courseIds.length
        ? supabase.from("lessons").select("id, course_id, module_id, order_index").in("course_id", courseIds)
        : Promise.resolve({ data: [] }),
      courseIds.length
        ? supabase.from("modules").select("id, course_id, order_index").in("course_id", courseIds)
            .order("order_index", { ascending: true })
        : Promise.resolve({ data: [] }),
      planIds.length
        ? supabase.from("installment_payments").select("*").in("plan_id", planIds)
            .eq("status", "pending").order("due_date", { ascending: true })
        : Promise.resolve({ data: [] }),
    ]);
  const enrolledCourses = enrolledCoursesResult.data;
  const courseById = new Map((enrolledCourses ?? []).map((c) => [c.id, c]));
  const progressRows = progressResult.data;
  const allLessons = lessonsResult.data;
  const allModules = modulesResult.data;

  function progressFor(courseId: string) {
    const total = (allLessons ?? []).filter((l) => l.course_id === courseId).length;
    const done = (progressRows ?? []).filter(
      (p) => p.course_id === courseId && p.completed,
    ).length;
    return total > 0 ? Math.round((done / total) * 100) : 0;
  }

  function nextLessonFor(courseId: string) {
    const completedLessonIds = new Set(
      (progressRows ?? [])
        .filter((row) => row.course_id === courseId && row.completed)
        .map((row) => row.lesson_id),
    );
    const orderedLessons = (allModules ?? [])
      .filter((module) => module.course_id === courseId)
      .sort((a, b) => a.order_index - b.order_index)
      .flatMap((module) =>
        (allLessons ?? [])
          .filter((lesson) => lesson.course_id === courseId && lesson.module_id === module.id)
          .sort((a, b) => a.order_index - b.order_index),
      );
    return orderedLessons.find((lesson) => !completedLessonIds.has(lesson.id)) ?? null;
  }

  const pendingInstallments = pendingInstallmentsResult.data;

  function nextInstallmentFor(courseId: string) {
    const plan = (plans ?? []).find((p) => p.course_id === courseId);
    if (!plan) return null;
    return (pendingInstallments ?? []).find((ip) => ip.plan_id === plan.id) ?? null;
  }

  const hasCompletedACourse = courseIds.some((id) => progressFor(id) >= 100);
  const { data: suggestedCourse } = hasCompletedACourse
    ? await supabase
        .from("courses")
        .select("slug, title_uz, title_ru, title_en")
        .eq("is_published", true)
        .not("id", "in", `(${courseIds.length ? courseIds.join(",") : "00000000-0000-0000-0000-000000000000"})`)
        .order("order_index", { ascending: true })
        .limit(1)
        .maybeSingle()
    : { data: null };

  const daysUntilExpiry = subscription
    ? Math.ceil(
        (new Date(subscription.current_period_end).getTime() - new Date().getTime()) /
          (24 * 60 * 60 * 1000),
      )
    : null;

  const avgProgress = courseIds.length
    ? Math.round(courseIds.reduce((sum, id) => sum + progressFor(id), 0) / courseIds.length)
    : 0;

  return (
    <div className="student-dashboard bg-amber-50 text-slate-950">
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      {payment === "return" && <TezCheckPaymentReturn />}
      {launchSettings.subscriptionsEnabled && daysUntilExpiry !== null && daysUntilExpiry <= 3 && (
        <ExpiryPopup daysLeft={daysUntilExpiry} />
      )}

      <div className="student-welcome animate-fade-up flex flex-col justify-between gap-5 rounded-3xl border border-slate-800/80 p-5 shadow-xl shadow-slate-950/10 sm:flex-row sm:items-center sm:p-7 lg:p-8">
        <div>
          <p className="mb-2 text-[10px] font-semibold tracking-[0.18em] text-amber-300 uppercase">Izdosh Academy · {t("nav.dashboard")}</p>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {profile?.full_name ? `${t("dashboard.title")}, ${profile.full_name.split(" ")[0]}` : t("dashboard.title")}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">{t("dashboard.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!!profile?.current_streak && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-3 py-1.5 text-sm text-amber-800">
              <Flame className="h-3.5 w-3.5" />
              {t("dashboard.streak", { count: profile.current_streak })}
            </span>
          )}
          {launchSettings.subscriptionsEnabled && (
            <Badge
              variant={subscription ? "default" : "outline"}
              className={subscription ? "" : "border-amber-300 bg-white text-amber-700"}
            >
              {subscription ? t("dashboard.subscriptionActive") : t("dashboard.subscriptionNone")}
            </Badge>
          )}
          {launchSettings.liveSessionsEnabled && (
            <Button asChild variant="outline" size="sm" className="border-amber-300 bg-white text-slate-800 hover:bg-amber-50">
              <Link href="/live">{t("nav.live")}</Link>
            </Button>
          )}
          <a href={launchSettings.supportTelegramUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center justify-center rounded-md border border-amber-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-amber-50">{t("dashboard.telegramSupport")}</a>
          <Button asChild variant="outline" size="sm" className="border-amber-300 bg-white text-slate-800 hover:bg-amber-50">
            <Link href="/profile">{t("dashboard.profile")}</Link>
          </Button>
        </div>
      </div>

      {courseAccess.length > 0 && (
        <div
          className="animate-fade-up mt-8 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4"
          style={{ animationDelay: "60ms" }}
        >
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
              <BookOpen className="h-4 w-4 text-amber-600" />
            </span>
            <p className="mt-3 font-mono text-xl font-semibold text-slate-950 sm:text-2xl">
              {courseAccess.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{t("dashboard.statCourses")}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </span>
            <p className="mt-3 font-mono text-xl font-semibold text-slate-950 sm:text-2xl">
              {avgProgress}%
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{t("dashboard.statAvgProgress")}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-white p-4">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100">
              <Flame className="h-4 w-4 text-amber-600" />
            </span>
            <p className="mt-3 font-mono text-xl font-semibold text-slate-950 sm:text-2xl">
              {profile?.current_streak ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">{t("dashboard.streakLabel")}</p>
          </div>
        </div>
      )}

      {launchSettings.subscriptionsEnabled && subscription && <DownsellBanner />}

      {!courseAccess.length ? (
        <div className="animate-fade-up mt-16 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-amber-300 bg-white px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
            <BookOpen className="h-6 w-6 text-amber-600" />
          </span>
          <p className="text-slate-600">{t("dashboard.noCourses")}</p>
          <Button asChild>
            <Link href="/courses">{t("dashboard.browseCourses")}</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          {courseAccess.map(({ courseId, accessLevel }, i) => {
            const course = courseById.get(courseId);
            if (!course) return null;
            const pct = progressFor(courseId);
            const nextLesson = nextLessonFor(courseId);
            const nextInstallment = nextInstallmentFor(courseId);
            const overdue = nextInstallment && new Date(nextInstallment.due_date) < new Date();
            return (
              <div
                key={courseId}
                className={`card-lift animate-fade-up overflow-hidden rounded-xl border border-amber-200 bg-white hover:border-amber-400 ${i === 0 ? "sm:col-span-2 xl:grid xl:grid-cols-[1.08fr_0.92fr]" : ""}`}
                style={{ animationDelay: `${100 + i * 60}ms` }}
              >
                <div className={`relative aspect-[21/9] w-full overflow-hidden bg-amber-100 ${i === 0 ? "xl:aspect-auto xl:min-h-[300px]" : ""}`}>
                  {course.cover_url ? (
                    <Image
                      src={course.cover_url}
                      alt=""
                      fill
                      sizes="(min-width: 640px) 50vw, 100vw"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <ImageOff className="h-6 w-6 text-amber-300" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-4">
                    <span className="line-clamp-1 font-semibold text-white">
                      {localizedField(course, "title", locale)}
                    </span>
                    {launchSettings.enabledCourseTiers.length > 1 && (
                      <Badge
                        variant={accessLevel === "start" ? "outline" : "default"}
                        className={accessLevel === "start" ? "border-white/40 bg-black/30 text-white" : ""}
                      >
                        {t(`course.tier${accessLevel.charAt(0).toUpperCase()}${accessLevel.slice(1)}`)}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className={`space-y-3 p-5 ${i === 0 ? "xl:flex xl:flex-col xl:justify-center xl:p-8" : ""}`}>
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span>{t("dashboard.progress")}</span>
                    <span className="font-mono text-slate-950">{pct}%</span>
                  </div>
                  <Progress value={pct} className="bg-amber-100" />

                  {nextInstallment && (
                    <div
                      className={`rounded-lg border p-3 text-sm ${
                        overdue
                          ? "border-red-300 bg-red-50"
                          : "border-amber-200 bg-amber-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={overdue ? "flex items-center gap-1.5 text-red-600" : "text-slate-700"}>
                          {overdue && <AlertTriangle className="h-4 w-4" />}
                          {t("dashboard.nextInstallment")}: {formatSom(nextInstallment.amount, locale)}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatDate(nextInstallment.due_date, locale)}
                        </span>
                      </div>
                      <div className="mt-2">
                        <PayInstallmentButton
                          installmentPaymentId={nextInstallment.id}
                        />
                      </div>
                    </div>
                  )}

                  <Button
                    asChild
                    variant={pct > 0 && pct < 100 ? "default" : "outline"}
                    className={`min-h-11 w-full ${pct > 0 && pct < 100 ? "shadow-md shadow-amber-900/10" : "border-amber-300 bg-white text-slate-800 hover:bg-amber-50"}`}
                  >
                    <Link href={nextLesson ? `/courses/${course.slug}/lessons/${nextLesson.id}` : `/courses/${course.slug}`}>
                      {pct >= 100
                        ? t("course.completed")
                        : pct > 0
                          ? t("course.continueLesson")
                          : t("course.startLesson")}
                    </Link>
                  </Button>

                  {accessLevel === "start" && launchSettings.enabledCourseTiers.length > 1 && (
                    <p className="rounded-lg border border-dashed border-amber-300 p-2 text-center text-xs text-slate-500">
                      {t("dashboard.startAccessNote")}{" "}
                      <Link href={`/courses/${course.slug}`} className="text-amber-700 hover:underline">
                        {t("course.upgradeTierTitle")}
                      </Link>
                    </p>
                  )}

                  {pct >= 100 && (
                    <Button
                      asChild
                      variant="outline"
                      className="w-full gap-1.5 border-amber-300 bg-white text-slate-800 hover:bg-amber-50"
                    >
                      <a href={`/api/certificates/${courseId}?locale=${locale}`}>
                        <Award className="h-4 w-4 text-amber-600" />
                        {t("course.downloadCertificate")}
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasCompletedACourse && suggestedCourse && (
        <div className="animate-fade-up mt-10 flex flex-col gap-4 rounded-xl border border-amber-300 bg-amber-100/60 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500/20">
              <Sparkles className="h-5 w-5 text-amber-700" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-slate-950">{t("dashboard.upsellTitle")}</h2>
              <p className="mt-1 text-sm text-slate-600">{t("dashboard.upsellDesc")}</p>
              <p className="mt-2 text-slate-800">{localizedField(suggestedCourse, "title", locale)}</p>
            </div>
          </div>
          <Button asChild size="sm" className="shrink-0">
            <Link href={`/courses/${suggestedCourse.slug}`}>{t("dashboard.browseMore")}</Link>
          </Button>
        </div>
      )}
    </div>
    </div>
  );
}
