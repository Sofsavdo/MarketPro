import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Lock, PlayCircle, Clock, Layers, BookOpen, ShoppingBag, ArrowDown } from "lucide-react";
import { getCourseBySlug, getCourseModulesWithLessons, localizedCourseDescription, localizedField } from "@/lib/courses";
import { getLessonAccess, getLessonLockStates, isFreePreview } from "@/lib/lms/access";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { isCourseReadyForSale } from "@/lib/lms/course-readiness";
import { COURSE_READINESS_BYPASS_SLUG } from "@/lib/offers/course-sale-config";
import { OPERATOR_SUPPORT_PHONE } from "@/lib/constants";
import { createClient, createPublicClient, createAdminClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/routing";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const locale = (await getLocale()) as Locale;
  const course = await getCourseBySlug(slug);
  if (!course) return {};

  const title = localizedField(course, "title", locale);
  const description = localizedCourseDescription(course, locale);

  return {
    title,
    description,
    alternates: {
      canonical: `/uz/courses/${slug}`,
      languages: { uz: `/uz/courses/${slug}` },
    },
    openGraph: {
      title,
      description,
      type: "website",
      images: course.cover_url ? [course.cover_url] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: course.cover_url ? [course.cover_url] : undefined,
    },
  };
}

/**
 * Course structured data (schema.org/Course) — gives search engines and AI
 * crawlers clean, unambiguous facts about the course (provider, price,
 * language) instead of having to infer them from page copy, and makes the
 * page eligible for Google's Course rich result.
 */
function CourseJsonLd({
  course,
  locale,
  slug,
}: {
  course: NonNullable<Awaited<ReturnType<typeof getCourseBySlug>>>;
  locale: Locale;
  slug: string;
}) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: localizedField(course, "title", locale),
    description: localizedCourseDescription(course, locale),
    url: `${siteUrl}/${locale}/courses/${slug}`,
    image: course.cover_url ?? undefined,
    provider: {
      "@type": "EducationalOrganization",
      name: "Izdosh Academy",
      sameAs: siteUrl,
    },
    ...(course.price_start > 0 && {
      offers: {
        "@type": "Offer",
        price: course.price_start,
        priceCurrency: "UZS",
        url: `${siteUrl}/${locale}/courses/${slug}`,
        availability: course.is_published
          ? "https://schema.org/InStock"
          : "https://schema.org/PreOrder",
      },
    }),
  };
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
  );
}
import { PurchaseButtons } from "@/components/course/purchase-buttons";
import { WaitlistForm } from "@/components/course/waitlist-form";
import { InstructorBadge } from "@/components/course/instructor-badge";
import { CourseReviews } from "@/components/course/course-reviews";
import { submitCourseReview } from "@/lib/lms/reviews-actions";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export default async function CourseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const [course, authContext] = await Promise.all([
    getCourseBySlug(slug),
    (async () => {
      const cookieStore = await cookies();
      const hasAuthCookie = cookieStore
        .getAll()
        .some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
      const supabase = hasAuthCookie ? await createClient() : await createPublicClient();
      const { data: { user } } = hasAuthCookie
        ? await supabase.auth.getUser()
        : { data: { user: null } };
      return { supabase, user };
    })(),
  ]);
  if (!course?.is_published) notFound();

  const { supabase, user } = authContext;
  const [modules, access, launchSettings, readyForSale, reviewResult] = await Promise.all([
    getCourseModulesWithLessons(course.id),
    getLessonAccess(user?.id ?? null, course.id),
    getAcademyLaunchSettings(),
    course.slug === COURSE_READINESS_BYPASS_SLUG
      ? Promise.resolve(true)
      : isCourseReadyForSale(course.id),
    supabase
      .from("course_reviews")
      .select("id, rating, comment, status, created_at, user_id")
      .eq("course_id", course.id)
      .order("created_at", { ascending: false }),
  ]);

  const allLessons = modules.flatMap((m) => m.lessons);
  const hasFreeIntro = allLessons.some((lesson) => isFreePreview(lesson));
  // The published Uzum offer is manually approved for launch. Other courses
  // stay purchase-gated until their lesson material is attached in the LMS.
  const courseReadyForSale = course.is_published && readyForSale;
  // Lock state only affects the curriculum when the learner already has
  // course access. Avoid per-lesson progress/quiz reads for logged-in visitors
  // who have not purchased the course; their preview state is derived from
  // isFreePreview below.
  const [lockMap, completedLessonCount] = await Promise.all([
    access.hasCourseAccess
      ? getLessonLockStates(user!.id, course.id, allLessons)
      : Promise.resolve(new Map(allLessons.map((lesson) => [lesson.id, false]))),
    user && allLessons.length > 0
      ? supabase
          .from("user_progress")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("completed", true)
          .in("lesson_id", allLessons.map((lesson) => lesson.id))
          .then(({ count }) => count ?? 0)
      : Promise.resolve(0),
  ]);

  // RLS already limits this to approved reviews plus the caller's own
  // (possibly still-pending) one — see course_reviews' select policy.
  const { data: reviewRows } = reviewResult;
  // Reviews are public, so displaying the reviewer's name needs the
  // service-role client — RLS on `profiles` only lets a session read its
  // own row, and full_name isn't sensitive enough to warrant a broader
  // public SELECT policy on the whole table.
  const reviewerIds = [...new Set((reviewRows ?? []).map((r) => r.user_id))];
  const reviewerAdmin = reviewerIds.length ? await createAdminClient() : null;
  const { data: reviewerProfiles } = reviewerAdmin
    ? await reviewerAdmin.from("profiles").select("id, full_name").in("id", reviewerIds)
    : { data: [] };
  const reviewerNameById = new Map((reviewerProfiles ?? []).map((p) => [p.id, p.full_name]));
  const allVisibleReviews = (reviewRows ?? []).map((r) => ({
    ...r,
    full_name: reviewerNameById.get(r.user_id) ?? null,
  }));
  // A still-pending review (only ever the caller's own, per RLS) never
  // counts toward the public list/average — it isn't published yet.
  const reviews = allVisibleReviews.filter((r) => r.status === "approved");
  const averageRating = reviews.length
    ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
    : null;
  const existingUserReview = user
    ? (allVisibleReviews.find((r) => r.user_id === user.id) ?? null)
    : null;

  // Reviewing requires finishing every lesson, not merely having access —
  // mirrors has_completed_course(), the actual enforcement point (this is
  // only for the UI to decide whether to show the form at all).
  const canReview = !!user && allLessons.length > 0 && completedLessonCount >= allLessons.length;

  return (
    <div className="w-full min-w-0 overflow-x-clip bg-amber-50 text-slate-950">
    <div className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-8 sm:pb-16 sm:pt-12">
      <CourseJsonLd course={course} locale={locale} slug={slug} />
      <div className="grid min-w-0 grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
      <div className="animate-fade-up min-w-0">
        {course.cover_url && (
          <div className="relative mb-7 aspect-video w-full overflow-hidden rounded-2xl border border-amber-200 bg-slate-950 shadow-lg shadow-amber-950/5">
            <Image
              src={course.cover_url}
              alt=""
              fill
              sizes="(min-width: 1024px) 760px, 100vw"
              priority
              className="object-contain"
            />
          </div>
        )}
        {!course.is_published && (
          <Badge variant="outline" className="border-amber-300 bg-white text-amber-700">
            {t("home.coursesSection.badgeComingSoon")}
          </Badge>
        )}
        <h1 className="mt-2 max-w-full break-words text-3xl font-bold leading-tight tracking-tight text-slate-950 sm:max-w-3xl sm:text-4xl lg:text-5xl">
          {course.slug === COURSE_READINESS_BYPASS_SLUG
            ? "Uzum Market’da savdoni noldan o‘rganing"
            : localizedField(course, "title", locale)}
        </h1>
        <p className="mt-4 max-w-full break-words text-base leading-7 text-slate-600 sm:max-w-2xl sm:text-lg">
          {localizedCourseDescription(course, locale)}
        </p>

        {course.instructor_name && (
          <div className="mt-4">
            <InstructorBadge
              name={course.instructor_name}
              avatarUrl={course.instructor_avatar_url}
              label={t("course.instructorLabel")}
            />
          </div>
        )}

        {course.is_published && (
          <div className="mt-6 flex flex-wrap gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm shadow-amber-950/[0.03]">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              {course.duration_months} {t("home.coursesSection.months")}
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm shadow-amber-950/[0.03]">
              <Layers className="h-3.5 w-3.5 text-amber-600" />
              {modules.length} {t("course.modules")}
            </span>
            <span className="inline-flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 shadow-sm shadow-amber-950/[0.03]">
              <BookOpen className="h-3.5 w-3.5 text-amber-600" />
              {allLessons.length} {t("course.lessons")}
            </span>
          </div>
        )}
      </div>

      {!course.is_published ? (
        <div className="animate-fade-up rounded-2xl border border-amber-200 bg-white p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-semibold text-slate-950">{t("course.waitlistTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("course.waitlistDesc")}</p>
          <div className="mt-4">
            <WaitlistForm courseId={course.id} />
          </div>
        </div>
      ) : (
        !courseReadyForSale && !access.hasCourseAccess ? (
          <div className="mt-6 rounded-xl border border-amber-300 bg-amber-100/60 px-4 py-4 text-sm text-slate-700 sm:px-5">
            <p className="font-semibold text-slate-950">{t("course.materialsPreparing")}</p>
            <p className="mt-1">{t("course.materialsPreparingDesc")}</p>
            <p className="mt-2">{t("course.supportPhoneNote")} <a href={`tel:${OPERATOR_SUPPORT_PHONE}`} className="font-semibold text-amber-800 underline underline-offset-2">+998 33 445 36 36</a></p>
          </div>
        ) : (
        access.accessLevel !== "pro" && (
          <>
          <aside id="purchase" className="animate-fade-up w-full min-w-0 scroll-mt-24 rounded-2xl border border-amber-300 bg-white p-4 shadow-xl shadow-amber-950/[0.07] sm:p-6 lg:sticky lg:top-24">
            <div className="flex items-center gap-3 border-b border-amber-100 pb-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100">
                <ShoppingBag className="h-5 w-5 text-amber-800" />
              </span>
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-950">
                  {access.accessLevel ? t("course.upgradeTierTitle") : t("course.buyTitle")}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{localizedField(course, "title", locale)}</p>
              </div>
            </div>
            <div className="pt-4">
              <PurchaseButtons
                courseId={course.id}
                returnTo={`/courses/${course.slug}`}
                prices={{
                  start: course.price_start,
                  standard: course.price_standard,
                  pro: course.price_pro,
                }}
                locale={locale}
                isLoggedIn={!!user}
                enabledTiers={launchSettings.enabledCourseTiers}
                tierBenefits={launchSettings.tierBenefits}
              />
            </div>
          </aside>
          </>
        )
        )
      )}
      </div>

      {course.is_published && (
        <>
          {course.slug === COURSE_READINESS_BYPASS_SLUG && (
            <section className="mt-8 rounded-2xl border border-amber-200 bg-white p-5 sm:p-6" aria-labelledby="course-format-heading">
              <h2 id="course-format-heading" className="text-xl font-bold text-slate-950">O‘qish tartibi</h2>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
                {hasFreeIntro
                  ? "Tanishtiruv videosini bepul ko‘ring. Qolgan darslar xariddan keyin ochiladi — telefon yoki kompyuterdan o‘zingizga qulay vaqtda o‘qing, amaliy andozalardan foydalaning va savollaringizni Telegram guruhida adminga yuboring."
                  : "Darslar xariddan keyin ochiladi — telefon yoki kompyuterdan o‘zingizga qulay vaqtda o‘qing, amaliy andozalardan foydalaning va savollaringizni Telegram guruhida adminga yuboring."}
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  ["O‘z vaqtingizda", "Darslarni istalgan payt davom ettiring."],
                  ["Tayyor andozalar", "Amaliy materiallarni kurs ichidan oling."],
                  ["Admin yordami", "Savollarni Telegram guruhida bering."],
                ].map(([title, description]) => (
                  <div key={title} className="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
                    <h3 className="text-sm font-semibold text-slate-950">{title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{description}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          <h2 className="mt-14 text-2xl font-bold text-slate-950">{t("course.curriculum")}</h2>
          {/* Collapsed by default, first module open — a 20-30 lesson course
              read as one long flat list is exactly the kind of "tiring"
              scroll this is meant to avoid; a module the student can
              scan/skip past at a glance is much easier to hold in mind. */}
          <Accordion
            type="multiple"
            defaultValue={modules[0] ? [modules[0].id] : []}
            className="mt-6"
          >
            {modules.map((mod, mi) => {
              const unlockedCount = mod.lessons.filter((lesson) =>
                access.hasCourseAccess ? !lockMap.get(lesson.id) : isFreePreview(lesson),
              ).length;
              return (
                <AccordionItem
                  key={mod.id}
                  value={mod.id}
                  className="mb-3 rounded-xl border border-amber-200 bg-white px-4"
                >
                  <AccordionTrigger className="py-4 text-sm">
                    <span className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-semibold text-amber-800">
                        {mi + 1}
                      </span>
                      <span className="min-w-0 flex-1 truncate pr-1 text-left font-semibold text-slate-950">
                        {localizedField(mod, "title", locale)}
                      </span>
                      <span className="shrink-0 text-xs font-normal text-slate-500">
                        <span className="hidden sm:inline">{unlockedCount > 0 && `${unlockedCount}/`}</span>
                        {mod.lessons.length} {t("course.lessons")}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="space-y-2">
                      {mod.lessons.map((lesson) => {
                        const locked = access.hasCourseAccess
                          ? lockMap.get(lesson.id)
                          : !isFreePreview(lesson);
                        return (
                          <Link
                            key={lesson.id}
                            href={locked ? "#" : `/courses/${course.slug}/lessons/${lesson.id}`}
                            className={cn(
                              "flex items-center gap-3 rounded-lg border border-amber-100 bg-amber-50/60 px-3 py-2.5 text-sm transition-colors",
                              locked ? "cursor-not-allowed opacity-60" : "hover:border-amber-400",
                            )}
                          >
                            <span className="relative flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md bg-amber-100 sm:h-11 sm:w-[72px]">
                              {lesson.thumbnail_url ? (
                                <Image
                                  src={lesson.thumbnail_url}
                                  alt=""
                                  fill
                                  sizes="72px"
                                  className="object-cover"
                                />
                              ) : (
                                <PlayCircle className="h-4 w-4 text-amber-400" />
                              )}
                              <span className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white/90">
                                {locked ? (
                                  <Lock className="h-2.5 w-2.5 text-slate-500" />
                                ) : (
                                  <PlayCircle className="h-2.5 w-2.5 text-amber-600" />
                                )}
                              </span>
                            </span>
                            <span className="min-w-0 flex-1 truncate text-slate-700">
                              {localizedField(lesson, "title", locale)}
                            </span>
                            {isFreePreview(lesson) && (
                              <Badge
                                variant="outline"
                                className="inline-flex shrink-0 border-amber-300 bg-white px-1.5 text-[10px] text-amber-700 sm:px-2 sm:text-xs"
                              >
                                {t("course.freePreview")}
                              </Badge>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>

          {(reviews.length > 0 || canReview) && (
            <CourseReviews
              reviews={reviews}
              average={averageRating}
              canReview={canReview}
              existingReview={
                existingUserReview
                  ? { rating: existingUserReview.rating, status: existingUserReview.status }
                  : null
              }
              action={submitCourseReview.bind(null, course.id, slug)}
              locale={locale}
            />
          )}
        </>
      )}
    </div>
    {course.is_published && courseReadyForSale && access.accessLevel !== "pro" && (
      <div className="fixed inset-x-0 bottom-0 z-40 w-full max-w-full border-t border-amber-200 bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_30px_rgba(15,23,42,0.12)] backdrop-blur sm:hidden">
        <a href="#purchase" className="flex min-h-12 w-full min-w-0 items-center justify-between gap-2 rounded-xl bg-amber-500 px-3 text-sm font-semibold text-slate-950 shadow-sm sm:px-4">
          <span className="min-w-0 flex-1 truncate">{access.accessLevel ? t("course.upgradeTierTitle") : t("course.buyTitle")}</span>
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs sm:gap-2 sm:text-sm">
            {course.price_start.toLocaleString("uz-UZ")} so‘m
            <ArrowDown className="h-4 w-4" />
          </span>
        </a>
      </div>
    )}
    </div>
  );
}
