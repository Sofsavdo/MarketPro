import type { Metadata } from "next";
import { getTranslations, getLocale, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { ArrowRight, ImageOff } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { WelcomeOfferPrice } from "@/components/offers/first-visit-offer";
import { getPublishedCourses, localizedField } from "@/lib/courses";
import type { Locale } from "@/i18n/routing";

export const revalidate = 300;
export const dynamic = "force-static";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return {
    title: t("coursesTitle"),
    description: t("coursesDescription"),
    keywords: t("coursesKeywords"),
    alternates: {
      canonical: "/uz/courses",
      languages: { uz: "/uz/courses" },
    },
    openGraph: { title: t("coursesTitle"), description: t("coursesDescription"), type: "website" },
  };
}

export default async function CoursesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: routeLocale } = await params;
  setRequestLocale(routeLocale);
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const courses = await getPublishedCourses();

  return (
    <div className="min-h-full w-full min-w-0 overflow-x-clip bg-slate-50 text-slate-950">
      <section className="bg-slate-950 py-10 text-white sm:py-14">
        <div className="mx-auto w-full min-w-0 max-w-6xl px-4">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-amber-300">
            {t("home.launch.courseLabel")}
          </p>
          <h1 className="mt-3 max-w-3xl text-balance text-3xl font-bold tracking-[-0.04em] sm:text-5xl">
            {t("home.coursesSection.title")}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-slate-300">
            {t("home.coursesSection.subtitle")}
          </p>
        </div>
      </section>

      <section className="mx-auto w-full min-w-0 max-w-6xl px-4 py-8 sm:py-12">
        {!courses.length && (
          <p className="border-t border-slate-200 pt-5 text-slate-600">{t("home.coursesSection.empty")}</p>
        )}

        <div className={courses.length === 1 ? "" : "grid gap-5 sm:grid-cols-2 lg:grid-cols-3"}>
          {courses.map((course) => {
            const isFeatured = courses.length === 1;
            return (
            <Link
              key={course.id}
              href={`/courses/${course.slug}`}
              aria-label={`${localizedField(course, "title", locale)} kursini ko‘rish`}
              className={isFeatured
                ? "group grid w-full min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 md:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]"
                : "group block min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"}
            >
              <div className={`relative aspect-video bg-slate-950 ${courses.length === 1 ? "md:aspect-auto md:min-h-[360px]" : ""}`}>
                {course.cover_url ? (
                  <Image
                    src={course.cover_url}
                    alt={localizedField(course, "title", locale)}
                    fill
                    sizes={courses.length === 1 ? "(min-width: 768px) 54vw, 100vw" : "(min-width: 1024px) 360px, (min-width: 640px) 45vw, 100vw"}
                    className="object-contain"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-500">
                    <ImageOff className="h-8 w-8" />
                  </div>
                )}
              </div>
              <div className={`flex min-w-0 flex-col ${courses.length === 1 ? "justify-center p-5 sm:p-7 lg:p-9" : "p-4 sm:p-5"}`}>
                {courses.length === 1 && (
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
                    {t("home.launch.selfPaced")}
                  </p>
                )}
                <h2 className={`${courses.length === 1 ? "mt-2 text-2xl sm:text-3xl" : "text-xl"} break-words font-semibold leading-tight text-slate-950`}>
                  {localizedField(course, "title", locale)}
                </h2>
                <p className={`mt-3 line-clamp-4 break-words text-sm leading-6 text-slate-600 ${courses.length === 1 ? "sm:text-base sm:leading-7" : ""}`}>
                  {localizedField(course, "description", locale)}
                </p>
                {course.instructor_name && (
                  <p className="mt-3 text-xs text-slate-500">
                    {t("course.instructorLabel")}: {course.instructor_name}
                  </p>
                )}
                <div className={`mt-5 flex min-w-0 flex-col gap-4 border-t border-slate-200 pt-5 ${courses.length === 1 ? "sm:flex-row sm:items-end sm:justify-between" : ""}`}>
                  {course.price_start > 0 && (
                    <div className="min-w-0">
                      <p className="text-xs text-slate-500">{t("home.launch.oneTimePrice")}</p>
                      <WelcomeOfferPrice
                        courseId={course.id}
                        regularPrice={course.price_start}
                        locale={locale}
                        tone="light"
                        className="mt-1 max-w-full"
                      />
                    </div>
                  )}
                  <span className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 text-sm font-semibold text-slate-950 transition-colors group-hover:bg-amber-400 ${isFeatured ? "w-full sm:w-auto" : "w-full"}`}>
                    {t("home.coursesSection.viewCourse")}
                    <ArrowRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </Link>
          )})}
        </div>
      </section>
    </div>
  );
}
