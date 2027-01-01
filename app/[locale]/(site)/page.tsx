import type { Metadata } from "next";
import { getTranslations, getLocale, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { ArrowRight, BookOpen, ChevronDown, ImageOff, PlayCircle, ShieldCheck, TrendingUp } from "lucide-react";
import { getCourseModulesWithLessons, getPublishedCourses, localizedCourseDescription, localizedField } from "@/lib/courses";
import { OPERATOR_SUPPORT_PHONE } from "@/lib/constants";
import type { Locale } from "@/i18n/routing";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { createPublicClient } from "@/lib/supabase/server";
import { getBunnyEmbedUrlSafe } from "@/lib/video/bunny";
import { privateHlsId } from "@/lib/video/private-hls";
import { SecureHlsVideo } from "@/components/course/secure-hls-video";
import {
  getLandingBlocks,
  localizedBlockContent,
  type HeroContent,
  type FeaturesContent,
  type CoursesCarouselContent,
  type TestimonialsContent,
  type PricingTeaserContent,
  type GuaranteeContent,
  type FaqContent,
  type GalleryContent,
} from "@/lib/landing";

export const revalidate = 300;
export const dynamic = "force-static";
export const metadata: Metadata = {
  alternates: {
    canonical: "/uz",
    languages: { uz: "/uz" },
  },
};

async function getPublicIntroPreview(firstLessonId: string) {
  const supabase = await createPublicClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id,title_uz,order_index,is_free_preview,bunny_video_id,video_url")
    .eq("id", firstLessonId)
    .maybeSingle();

  // The public preview must be the same first lesson that a newly enrolled
  // student sees. Requiring an explicit intro title avoids exposing another
  // lesson if the course order is changed later.
  if (!lesson || !lesson.is_free_preview || !/tanish(?:uv|tiruv)/i.test(lesson.title_uz ?? "")) return null;

  const hlsPackageId = privateHlsId(lesson.video_url);
  const bunnyEmbedUrl = lesson.bunny_video_id
    ? getBunnyEmbedUrlSafe(lesson.bunny_video_id)
    : null;
  if (!hlsPackageId && !bunnyEmbedUrl) return null;

  return {
    title: lesson.title_uz,
    secureHlsUrl: hlsPackageId ? `/api/lessons/${lesson.id}/hls` : null,
    embedUrl: bunnyEmbedUrl,
  };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: routeLocale } = await params;
  setRequestLocale(routeLocale);
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const [courses, blocks, launchSettings] = await Promise.all([
    getPublishedCourses(),
    getLandingBlocks(),
    getAcademyLaunchSettings(),
  ]);
  const firstCourse = courses[0];
  const courseModules = firstCourse ? await getCourseModulesWithLessons(firstCourse.id) : [];
  const introLesson = courseModules.flatMap((module) => module.lessons)
    .find((lesson) => lesson.is_free_preview && /tanish(?:uv|tiruv)/i.test(lesson.title_uz ?? "")) ?? null;
  const introPreview = introLesson ? await getPublicIntroPreview(introLesson.id) : null;

  const blockByKey = new Map(blocks.map((block) => [block.key, block]));
  const isVisible = (key: string) => blocks.find((block) => block.key === key)?.isVisible ?? false;
  const storedHero = localizedBlockContent<"hero">(blockByKey.get("hero"), locale) as HeroContent | null;
  const hero = locale === "uz" && storedHero
    ? { ...storedHero, subtitle: "4 modul, 22 ta video dars. Mahsulot tanlash, Uzum Seller’da do‘kon va kartochka yaratish, buyurtmalarni bajarish hamda reklamani tahlil qilishni o‘zingizga qulay vaqtda o‘rganing." }
    : storedHero;
  const storedFeatures = localizedBlockContent<"features">(blockByKey.get("features"), locale) as FeaturesContent | null;
  const features = locale === "uz" && storedFeatures
    ? {
        ...storedFeatures,
        title: "Kursda oladigan amaliy ko‘nikmalaringiz",
        items: [
          { title: "Mahsulot va hisob-kitob", desc: "Talabni tekshirish, mahsulot tanlash va xarajatlarni hisoblashni o‘rganing." },
          { title: "Seller’da amaliyot", desc: "Do‘kon ochish, kartochka tayyorlash va buyurtmalarni bajarishni ko‘ring." },
          { title: "Video va andozalar", desc: "22 ta darsni o‘z vaqtingizda o‘ting, amaliy materiallardan foydalaning." },
          { title: "Telegram’da yordam", desc: "Kurs yoki to‘lov bo‘yicha savolingizni admin guruhida bering." },
        ],
      }
    : storedFeatures;
  const storedCoursesCarousel = localizedBlockContent<"courses_carousel">(
    blockByKey.get("courses_carousel"),
    locale,
  ) as CoursesCarouselContent | null;
  const coursesCarousel = locale === "uz" && storedCoursesCarousel
    ? {
        ...storedCoursesCarousel,
        title: "Uzum Market’da savdoni o‘rganing",
        subtitle: "Bitta boshlang‘ich tarifda 4 modul, 22 ta video dars, amaliy andozalar va Telegram’da admin yordami.",
      }
    : storedCoursesCarousel;
  const testimonials = localizedBlockContent<"testimonials">(
    blockByKey.get("testimonials"),
    locale,
  ) as TestimonialsContent | null;
  const pricingTeaser = localizedBlockContent<"pricing_teaser">(
    blockByKey.get("pricing_teaser"),
    locale,
  ) as PricingTeaserContent | null;
  const guarantee = localizedBlockContent<"guarantee">(
    blockByKey.get("guarantee"),
    locale,
  ) as GuaranteeContent | null;
  const storedFaq = localizedBlockContent<"faq">(blockByKey.get("faq"), locale) as FaqContent | null;
  const faq = locale === "uz" && storedFaq
    ? {
        ...storedFaq,
        title: "Ko‘p so‘raladigan savollar",
        items: [
          { q: "Kurs kimlar uchun?", a: "Uzum Market’da ilk do‘konini ochmoqchi bo‘lganlar va mavjud savdosini marketplace’ga olib chiqmoqchi bo‘lganlar uchun." },
          { q: "Kursda nimalar bor?", a: "4 modul va 22 ta video dars: mahsulot tanlashdan Seller’dagi amaliy bosqichlar va savdo tahliligacha. Darslar hamda amaliy andozalar o‘quvchi kabinetida joylanadi." },
          { q: "Bepul ko‘rish mumkin bo‘lgan dars bormi?", a: introPreview ? "Faqat tanishtiruv videosi bepul. Qolgan darslar kurs xarid qilingandan keyin ochiladi." : "Hozircha bepul ochiq dars joylanmagan. Tanishtiruv videosi qo‘shilgach, faqat o‘sha video bepul ko‘riladi; qolgan darslar xariddan keyin ochiladi." },
          { q: "Kursni qachon boshlayman?", a: "To‘lov tasdiqlangach kurs o‘quvchi kabinetingizda ochiladi. Darslarni telefon yoki kompyuterdan o‘zingizga qulay vaqtda ko‘rasiz." },
          { q: "Savolim yoki to‘lovda muammo bo‘lsa kimga yozaman?", a: "Telegram’dagi qo‘llab-quvvatlash guruhida adminga yozing yoki +998 33 445 36 36 raqamiga qo‘ng‘iroq qiling." },
        ],
      }
    : storedFaq;
  const gallery = localizedBlockContent<"gallery">(blockByKey.get("gallery"), locale) as GalleryContent | null;
  const firstCourseHref = firstCourse ? `/courses/${firstCourse.slug}` : "/courses";
  const firstCourseTitle = firstCourse ? localizedField(firstCourse, "title", locale) : null;
  const highlightedHeroTitle = locale === "uz"
    ? hero?.title.match(/^(Uzum Market[’'`‘]da)(.*)$/i)
    : null;
  const totalCourseLessons = courseModules.reduce((total, module) => total + module.lessons.length, 0);
  const showPricing = Boolean(
    launchSettings.subscriptionsEnabled && pricingTeaser && isVisible("pricing_teaser"),
  );
  const showGuarantee = Boolean(guarantee && isVisible("guarantee"));

  return (
    <div className="w-full min-w-0 overflow-x-clip bg-slate-50 text-slate-950">
      {hero && isVisible("hero") && (
        <section className="relative isolate overflow-hidden bg-[#0b1423] text-white">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -right-40 -top-44 h-[34rem] w-[34rem] rounded-full bg-lime-300/[0.09] blur-3xl" />
            <div className="absolute -bottom-60 -left-40 h-[30rem] w-[30rem] rounded-full bg-cyan-700/[0.08] blur-3xl" />
          </div>
          <div className="relative mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 items-center gap-8 px-4 pb-9 pt-9 sm:gap-10 sm:pb-12 sm:pt-12 xl:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] xl:gap-12 xl:pb-14 xl:pt-14">
            <div className="min-w-0 xl:py-2">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime-300 sm:text-sm">
                {hero.eyebrow}
              </p>
              <h1 className="mt-4 max-w-3xl text-pretty text-4xl font-bold leading-[1.04] tracking-[-0.045em] text-white sm:text-5xl lg:text-6xl xl:text-7xl">
                {highlightedHeroTitle ? (
                  <>
                    <span className="text-lime-300">{highlightedHeroTitle[1]}</span>
                    {highlightedHeroTitle[2]}
                  </>
                ) : hero.title}
              </h1>
              <p className="mt-5 max-w-xl text-pretty text-base leading-7 text-slate-300 sm:text-lg sm:leading-8">
                {hero.subtitle}
              </p>
              <div className="mt-7 flex min-w-0 flex-row flex-wrap items-center gap-x-5 gap-y-4">
                <Button
                  asChild
                  size="lg"
                  className="h-12 shrink-0 justify-center gap-2 rounded-lg bg-lime-300 px-5 font-semibold text-slate-950 hover:bg-lime-200 focus-visible:ring-lime-300"
                >
                  <Link href={firstCourseHref}>
                    {hero.ctaPrimary}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
                {introPreview && (
                  <a
                    href="#free-preview"
                    className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white underline decoration-white/35 underline-offset-4 hover:text-lime-200 hover:decoration-lime-200"
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    Bepul tanishuv darsini ko‘rish
                  </a>
                )}
                {firstCourse && firstCourse.price_start > 0 && (
                  <p className="text-sm font-semibold text-white">Kurs narxi: {firstCourse.price_start.toLocaleString("uz-UZ")} so‘m</p>
                )}
              </div>
            </div>

            {introPreview ? <div id="free-preview" className="min-w-0 scroll-mt-24 xl:pl-2">
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111e30] shadow-2xl shadow-black/20">
                <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-lime-300/15 text-lime-300">
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-lime-300 sm:text-[11px]">Bepul tanishuv darsi</p>
                      <p className="truncate text-sm font-semibold text-white">{introPreview.title}</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-lime-300/25 px-2.5 py-1 text-[10px] font-semibold text-lime-200 sm:text-xs">Ochiq dars</span>
                </div>
                <div className="relative aspect-video overflow-hidden bg-black">
                  {introPreview.secureHlsUrl ? (
                    <SecureHlsVideo url={introPreview.secureHlsUrl} />
                  ) : introPreview.embedUrl ? (
                    <iframe
                      src={introPreview.embedUrl}
                      title="Izdosh Academy — bepul tanishuv darsi"
                      className="h-full w-full"
                      allow="accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;"
                      allowFullScreen
                    />
                  ) : null}
                </div>
                <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <p className="min-w-0 text-xs leading-5 text-slate-300">Kurs mazmuni va dars uslubini xarid qilishdan oldin ko‘ring.</p>
                  <Button asChild size="sm" className="min-h-10 shrink-0 gap-2 rounded-lg bg-lime-300 px-4 font-semibold text-slate-950 hover:bg-lime-200">
                    <Link href={firstCourseHref}>
                      Kurs tafsilotlari
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            </div> : (
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111e30] shadow-2xl shadow-black/20">
                <div className="relative aspect-video bg-slate-950">
                  {firstCourse?.cover_url ? (
                    <Image src={firstCourse.cover_url} alt={firstCourseTitle ?? "Uzum Market kursi"} fill sizes="(min-width: 1280px) 42vw, 100vw" className="object-contain" priority />
                  ) : (
                    <div className="flex h-full items-center justify-center text-lime-300"><BookOpen className="h-12 w-12" aria-hidden="true" /></div>
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-lime-300">Amaliy onlayn kurs</p>
                  <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">{firstCourseTitle ?? "Uzum Market’da savdo"}</h2>
                  <p className="mt-2 text-sm leading-6 text-slate-300">4 modul va {totalCourseLessons || 22} ta video dars. Kurs tafsilotlari va to‘liq dastur bilan tanishing.</p>
                  <Button asChild size="sm" className="mt-4 min-h-10 gap-2 rounded-lg bg-lime-300 px-4 font-semibold text-slate-950 hover:bg-lime-200">
                    <Link href={firstCourseHref}>Kurs dasturini ko‘rish<ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                </div>
              </div>
            )}

            <div className="mt-2 grid grid-cols-3 border-t border-slate-800 pt-4 sm:mt-4 sm:pt-5 xl:col-span-2">
              {[
                [hero.stat1Value, hero.stat1Label],
                [hero.stat2Value, hero.stat2Label],
                [hero.stat3Value, hero.stat3Label],
              ].map(([value, label], index) => (
                <div
                  key={`${value}-${label}`}
                  className={`min-w-0 px-2 text-center sm:px-4 ${index > 0 ? "border-l border-slate-800" : ""}`}
                >
                  <p className="text-base font-semibold leading-5 text-white sm:text-lg">{value}</p>
                  <p className="mt-1 text-[11px] leading-4 text-slate-400 sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {features && isVisible("features") && (
        <section className="bg-slate-50 py-11 sm:py-14">
          <div className="mx-auto max-w-6xl px-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
                {t("home.launch.learningFormat")}
              </p>
              <h2 className="mt-3 text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
                {features.title}
              </h2>
            </div>
            <div className="mt-7 grid gap-x-8 sm:grid-cols-2 lg:mt-9 lg:grid-cols-4">
              {features.items.map((feature, index) => (
                <article key={`${feature.title}-${index}`} className="border-t border-slate-300 py-5 sm:py-6">
                  <p className="text-xs font-semibold tracking-[0.12em] text-amber-800">
                    {String(index + 1).padStart(2, "0")}
                  </p>
                  <h3 className="mt-3 text-base font-semibold leading-6 text-slate-950">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-600">{feature.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {coursesCarousel && isVisible("courses_carousel") && (
        <section id="course-content" className="scroll-mt-20 border-y border-slate-200 bg-white py-11 sm:py-14">
          <div className="mx-auto max-w-6xl px-4">
            <div className="grid gap-6 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:items-end">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
                  {t("home.launch.courseLabel")}
                </p>
                <h2 className="mt-3 text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
                  {coursesCarousel.title}
                </h2>
              </div>
              <p className="max-w-2xl text-base leading-7 text-slate-600 lg:justify-self-end">
                {coursesCarousel.subtitle}
              </p>
            </div>

            {!courses.length && (
              <p className="mt-8 border-t border-slate-200 pt-5 text-slate-600">
                {t("home.coursesSection.empty")}
              </p>
            )}

            {courses.length === 1 && firstCourse && (
              <article className="mt-8 grid overflow-hidden rounded-xl border border-slate-200 bg-slate-50 md:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]">
                <div className="relative aspect-video bg-slate-950">
                  {firstCourse.cover_url ? (
                    <Image
                      src={firstCourse.cover_url}
                      alt={firstCourseTitle ?? ""}
                      fill
                      sizes="(min-width: 768px) 50vw, 100vw"
                      className="object-contain"
                    />
                  ) : (
                    <div className="flex h-full min-h-52 items-center justify-center text-slate-500">
                      <ImageOff className="h-8 w-8" />
                    </div>
                  )}
                </div>
                <div className="flex min-w-0 flex-col justify-center p-5 sm:p-7 lg:p-8">
                  <p className="text-xs font-semibold uppercase tracking-[0.13em] text-amber-800">
                    {t("home.launch.selfPaced")}
                  </p>
                  <h3 className="mt-2 text-2xl font-bold leading-tight tracking-[-0.03em] text-slate-950 sm:text-3xl">
                    {firstCourseTitle}
                  </h3>
                  <p className="mt-3 line-clamp-4 text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
                    {localizedCourseDescription(firstCourse, locale)}
                  </p>
                  <div className="mt-5 flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs text-slate-500">{t("home.launch.oneTimePrice")}</p>
                      <p className="mt-1 text-2xl font-bold tracking-tight text-slate-950">{firstCourse.price_start.toLocaleString("uz-UZ")} so‘m</p>
                    </div>
                    <Button asChild size="lg" className="h-11 justify-center gap-2 rounded-lg bg-lime-300 px-5 font-semibold text-slate-950 hover:bg-lime-200 focus-visible:ring-lime-400">
                      <Link href={`/courses/${firstCourse.slug}`}>
                        {t("home.coursesSection.viewCourse")}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </article>
            )}

            {courses.length > 1 && (
              <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {courses.map((course) => (
                  <Link
                    key={course.id}
                    href={`/courses/${course.slug}`}
                    className="group min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-amber-600"
                  >
                    <div className="relative aspect-video bg-slate-100">
                      {course.cover_url ? (
                        <Image
                          src={course.cover_url}
                          alt={localizedField(course, "title", locale)}
                          fill
                          sizes="(min-width: 1024px) 360px, (min-width: 640px) 45vw, 100vw"
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-400">
                          <ImageOff className="h-7 w-7" />
                        </div>
                      )}
                    </div>
                    <div className="p-5">
                      <h3 className="text-lg font-semibold leading-6 text-slate-950">
                        {localizedField(course, "title", locale)}
                      </h3>
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">
                        {localizedCourseDescription(course, locale)}
                      </p>
                      <div className="mt-5 flex items-center justify-between border-t border-slate-200 pt-4">
                        <p className="font-semibold text-slate-950">{course.price_start.toLocaleString("uz-UZ")} so‘m</p>
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-800">
                          {t("home.coursesSection.viewCourse")}
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {locale === "uz" && firstCourse && courseModules.length > 0 && (
        <section id="course-path" className="overflow-hidden bg-amber-50 py-14 sm:py-18">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start lg:gap-12">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">Kurs dasturi</p>
              <h2 className="mt-3 max-w-xl text-balance text-3xl font-bold tracking-[-0.04em] text-slate-950 sm:text-4xl">
                Mahsulot tanlashdan savdoni yuritishgacha
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
                Darslar tartib bilan joylangan. Har bir modulni ochib, ichidagi mavzular bilan tanishing.
              </p>

              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm shadow-amber-950/[0.03]">
                  <BookOpen className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  <p className="mt-3 text-2xl font-black tracking-tight text-slate-950">{courseModules.length}</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">modul</p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-white p-4 shadow-sm shadow-amber-950/[0.03]">
                  <PlayCircle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  <p className="mt-3 text-2xl font-black tracking-tight text-slate-950">{totalCourseLessons}</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">dars</p>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-slate-950 p-5 text-white sm:p-6">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-amber-300">O‘qish tartibi</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  {introPreview
                    ? "Tanishtiruv videosini bepul ko‘ring. Qolgan darslar xariddan keyin ochiladi — telefon yoki kompyuterdan o‘z vaqtingizda davom eting."
                    : "Xariddan keyin darslar va amaliy materiallar kabinetingizda ochiladi. Telefon yoki kompyuterdan o‘z vaqtingizda o‘qing."}
                </p>
                <Button asChild size="lg" className="mt-5 h-11 gap-2 px-5">
                  <Link href={firstCourseHref}>
                    Kurs sahifasini ko‘rish
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </div>

            <div className="relative min-w-0">
              <div aria-hidden="true" className="absolute -right-16 -top-12 h-40 w-40 rounded-full bg-amber-200/60 blur-3xl" />
              <div className="relative space-y-3">
                {courseModules.map((module, index) => {
                  const moduleTitle = localizedField(module, "title", locale);
                  return (
                    <details
                      key={module.id}
                      open={index === 0}
                      className="group overflow-hidden rounded-xl border border-amber-200 bg-white shadow-sm shadow-amber-950/[0.04] open:border-amber-400"
                    >
                      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 marker:hidden sm:gap-4 sm:px-5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-sm font-black text-amber-900">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold leading-5 text-slate-950 sm:text-base">{moduleTitle}</span>
                          <span className="mt-1 block text-xs text-slate-500">{module.lessons.length} ta dars</span>
                        </span>
                        <ChevronDown className="h-5 w-5 shrink-0 text-amber-800 transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="border-t border-amber-100 px-4 pb-4 pt-3 sm:px-5">
                        {module.lessons.length > 0 ? (
                          <ul className="space-y-2">
                            {module.lessons.slice(0, 4).map((lesson) => (
                              <li key={lesson.id} className="flex min-w-0 items-start gap-2.5 text-sm leading-5 text-slate-700">
                                <PlayCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                                <span className="min-w-0">{localizedField(lesson, "title", locale)}</span>
                              </li>
                            ))}
                            {module.lessons.length > 4 && (
                              <li className="pl-6 text-xs font-medium text-slate-500">Yana {module.lessons.length - 4} ta dars</li>
                            )}
                          </ul>
                        ) : (
                          <p className="text-sm text-slate-500">Darslar tayyorlanmoqda.</p>
                        )}
                      </div>
                    </details>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {locale === "uz" && (
        <section className="bg-slate-950 py-12 text-white sm:py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-300">Amaliy natija maqsadi</p>
              <h2 className="mt-3 text-balance text-3xl font-bold tracking-[-0.035em] text-white sm:text-4xl">
                2–3 oyda savdoni yo‘lga qo‘yish uchun aniq ko‘rsatkichlar
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300 sm:text-base sm:leading-7">
                Kursdagi amaliy qadamlarni izchil bajaring va do‘koningiz uchun tovar aylanmasiga yetarli mablag‘ ajrating.
              </p>
            </div>

            <div className="mt-7 grid gap-4 sm:grid-cols-2">
              <article className="rounded-2xl border border-amber-300/20 bg-gradient-to-br from-amber-300/[0.12] to-slate-900/70 p-5 sm:p-6">
                <TrendingUp className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <p className="mt-4 text-sm font-medium text-slate-300">Do‘kon aylanmasi uchun maqsad</p>
                <p className="mt-1 text-3xl font-black tracking-tight text-amber-200 sm:text-4xl">40–50 mln so‘m</p>
              </article>
              <article className="rounded-2xl border border-emerald-300/20 bg-gradient-to-br from-emerald-300/[0.1] to-slate-900/70 p-5 sm:p-6">
                <TrendingUp className="h-5 w-5 text-emerald-300" aria-hidden="true" />
                <p className="mt-4 text-sm font-medium text-slate-300">Sof foyda uchun maqsad</p>
                <p className="mt-1 text-3xl font-black tracking-tight text-emerald-200 sm:text-4xl">5–10 mln so‘m</p>
              </article>
            </div>

            <p className="mt-4 max-w-4xl rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs leading-5 text-slate-300 sm:text-sm sm:leading-6">
              Bu ko‘rsatkichlarga chiqish uchun darslardagi amaliy topshiriqlarni to‘liq bajaring, mahsulot va xarajatlarni puxta hisoblang, aylanma mablag‘ni reja asosida yo‘naltiring. Natija mahsulot tanlovi, mablag‘ va bozor talabiga qarab shakllanadi.
            </p>
          </div>
        </section>
      )}

      <section className="bg-slate-100 py-11 sm:py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-800">
              {t("home.launch.forWhom")}
            </p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
              {t("home.paths.title")}
            </h2>
            <p className="mt-3 text-base leading-7 text-slate-600">{t("home.paths.subtitle")}</p>
          </div>
          <div className="mt-7 grid gap-8 sm:grid-cols-2 sm:gap-12">
            {[
              [t("home.paths.path1Title"), t("home.paths.path1Desc")],
              [t("home.paths.path2Title"), t("home.paths.path2Desc")],
            ].map(([title, description], index) => (
              <article key={title} className="border-t border-slate-300 pt-5 sm:pt-6">
                <p className="text-xs font-semibold tracking-[0.12em] text-amber-800">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-3 text-lg font-semibold text-slate-950">{title}</h3>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {testimonials && isVisible("testimonials") && testimonials.items.length > 0 && (
        <section className="bg-white py-11 sm:py-14">
          <div className="mx-auto max-w-6xl px-4">
            <div className="max-w-2xl">
              <h2 className="text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
                {testimonials.title}
              </h2>
              <p className="mt-3 text-base leading-7 text-slate-600">{testimonials.subtitle}</p>
            </div>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {testimonials.items.map((item) => (
                <figure key={item.name} className="border-t border-slate-200 py-5">
                  <blockquote className="text-sm leading-6 text-slate-700">“{item.quote}”</blockquote>
                  <figcaption className="mt-4 text-sm font-semibold text-slate-950">
                    {item.name}
                    <span className="mt-0.5 block text-xs font-normal text-slate-500">{item.role}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {(showPricing || showGuarantee) && (
        <section className="border-y border-slate-200 bg-white px-4 py-10 sm:py-14">
          <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2">
            {showPricing && pricingTeaser && (
              <div className="flex flex-col items-start gap-3 border-t border-slate-200 pt-5">
                <h2 className="text-xl font-bold text-slate-950">{pricingTeaser.title}</h2>
                <p className="text-sm leading-6 text-slate-600">{pricingTeaser.subtitle}</p>
                <Button asChild className="mt-2">
                  <Link href="/pricing">{pricingTeaser.cta}</Link>
                </Button>
              </div>
            )}
            {showGuarantee && guarantee && (
              <div className="flex flex-col items-start gap-3 border-t border-slate-200 pt-5">
                <ShieldCheck className="h-5 w-5 text-amber-700" />
                <h2 className="text-xl font-bold text-slate-950">{guarantee.title}</h2>
                <p className="text-sm leading-6 text-slate-600">{guarantee.desc}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {faq && isVisible("faq") && faq.items.length > 0 && (
        <section className="bg-slate-50 py-11 sm:py-14">
          <div className="mx-auto max-w-3xl px-4">
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: faq.items.map((item) => ({
                    "@type": "Question",
                    name: item.q,
                    acceptedAnswer: { "@type": "Answer", text: item.a },
                  })),
                }),
              }}
            />
            <h2 className="text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
              {faq.title}
            </h2>
            <div className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
              {faq.items.map((item, index) => (
                <details key={`${item.q}-${index}`} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-semibold leading-6 text-slate-950 marker:hidden">
                    {item.q}
                    <span aria-hidden="true" className="shrink-0 text-lg font-normal leading-5 text-amber-800 transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-2xl pr-7 text-sm leading-6 text-slate-600">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {gallery && gallery.items.length > 0 && isVisible("gallery") && (
        <section className="border-t border-slate-200 bg-white py-11 sm:py-14">
          <div className="mx-auto max-w-6xl px-4">
            <div className="max-w-2xl">
              <h2 className="text-balance text-3xl font-bold tracking-[-0.035em] text-slate-950 sm:text-4xl">
                {gallery.title}
              </h2>
              <p className="mt-3 text-base leading-7 text-slate-600">{gallery.subtitle}</p>
            </div>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {gallery.items.map((item, index) => (
                <figure key={`${item.imageUrl}-${index}`} className="min-w-0 overflow-hidden rounded-lg border border-slate-200">
                  <div className="relative aspect-[4/3] bg-slate-100">
                    <Image src={item.imageUrl} alt={item.caption} fill sizes="(min-width: 1024px) 360px, 100vw" className="object-cover" />
                  </div>
                  {item.caption && <figcaption className="px-4 py-3 text-sm text-slate-600">{item.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="bg-slate-950 py-9 text-white sm:py-11">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">{t("home.launch.supportTitle")}</h2>
            <p className="mt-1 text-sm text-slate-400">{t("home.launch.supportDescription")}</p>
          </div>
          <a
            href={`tel:${OPERATOR_SUPPORT_PHONE}`}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            +998 33 445 36 36
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </section>

    </div>
  );
}
