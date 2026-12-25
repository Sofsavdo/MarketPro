import { getTranslations, getLocale, setRequestLocale } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  ShieldCheck,
  Sparkles,
  Layers,
  Languages,
  ArrowRight,
  ImageOff,
  Star,
  Wallet,
  Rocket,
  Briefcase,
} from "lucide-react";
import { getPublishedCourses, localizedField } from "@/lib/courses";
import { formatSom } from "@/lib/utils";
import type { Locale } from "@/i18n/routing";
import { CourseCarousel } from "@/components/home/course-carousel";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { HeroShowcase } from "@/components/home/hero-showcase";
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

// Public, identical for every visitor — cache it instead of hitting
// Supabase on every request. 5 minutes is plenty fresh for content that
// changes a handful of times a week from the admin panel.
export const revalidate = 300;
export const dynamic = "force-static";

// Features items are positional (item 0 always gets Sparkles, etc.) — see
// lib/lms/landing-actions.ts's comment on why that block's list isn't
// admin-resizable the way testimonials/FAQ are.
const FEATURE_ICONS = [Sparkles, Layers, ShieldCheck, Languages];

/*
 * The landing page uses the light citrus surface (amber-100/amber-50) against
 * the Midnight Blue used in product areas (dashboard, admin, course player). The distinction is
 * deliberate: a marketing page reads open and inviting, the product itself
 * (below, via Button/Badge default variants and the rest of the app) stays
 * the dark app surface. Because of that split, this page avoids
 * the shared Card/Accordion primitives — their brand-book dark styling
 * (Card: Midnight Blue bg, white text) is correct for every other page but
 * would be unreadable here, so course/testimonial cards use bespoke light
 * markup instead. Button/Badge's *default* (solid citrus) variant works on
 * any background and is reused as-is; their outline/ghost/secondary
 * variants assume a dark page and are avoided here.
 *
 * Every section below (except the course carousel's actual course data,
 * which still comes from the courses table) is driven by landing_blocks —
 * see /admin/landing. A block that's missing or hidden simply doesn't
 * render; sections render in the blocks' own order_index order.
 */
export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: routeLocale } = await params;
  setRequestLocale(routeLocale);
  const t = await getTranslations();
  const locale = (await getLocale()) as Locale;
  const [courses, blocks, launchSettings] = await Promise.all([getPublishedCourses(), getLandingBlocks(), getAcademyLaunchSettings()]);

  const cheapestStartPrice = courses
    .filter((c) => c.price_start > 0)
    .reduce<number | null>((min, c) => {
      return min === null ? c.price_start : Math.min(min, c.price_start);
    }, null);

  const blockByKey = new Map(blocks.map((b) => [b.key, b]));
  const visibleOrderedKeys = blocks.filter((b) => b.isVisible).map((b) => b.key);

  const hero = localizedBlockContent<"hero">(blockByKey.get("hero"), locale) as HeroContent | null;
  const features = localizedBlockContent<"features">(blockByKey.get("features"), locale) as FeaturesContent | null;
  const coursesCarousel = localizedBlockContent<"courses_carousel">(
    blockByKey.get("courses_carousel"),
    locale,
  ) as CoursesCarouselContent | null;
  const testimonials = localizedBlockContent<"testimonials">(
    blockByKey.get("testimonials"),
    locale,
  ) as TestimonialsContent | null;
  const pricingTeaser = localizedBlockContent<"pricing_teaser">(
    blockByKey.get("pricing_teaser"),
    locale,
  ) as PricingTeaserContent | null;
  const guarantee = localizedBlockContent<"guarantee">(blockByKey.get("guarantee"), locale) as GuaranteeContent | null;
  const faq = localizedBlockContent<"faq">(blockByKey.get("faq"), locale) as FaqContent | null;
  const gallery = localizedBlockContent<"gallery">(blockByKey.get("gallery"), locale) as GalleryContent | null;

  return (
    <div className="bg-amber-50 text-slate-950">
      {hero && visibleOrderedKeys.includes("hero") && (
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background:
                "radial-gradient(560px circle at 12% -10%, rgba(148,200,61,0.2), transparent 60%), radial-gradient(480px circle at 92% 10%, rgba(16,185,129,0.12), transparent 60%)",
            }}
          />
          <div className="relative mx-auto max-w-6xl px-4 pb-12 pt-12 sm:pb-16 sm:pt-20 lg:pb-20 lg:pt-24">
            <div className="grid items-center gap-12 lg:grid-cols-[0.93fr_1.07fr] lg:gap-12">
              <div className="animate-fade-up relative z-10 text-center lg:text-left">
                <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-amber-300 bg-white/70 px-3.5 py-2 text-[11px] font-semibold tracking-wide text-amber-900 shadow-sm shadow-amber-900/5 sm:text-xs">
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  {hero.eyebrow}
                </span>
                <h1
                  className="mt-6 text-balance text-4xl font-bold leading-[1.08] tracking-[-0.045em] text-slate-950 sm:text-5xl lg:text-[3.5rem] xl:text-6xl"
                  style={{ animationDelay: "60ms" }}
                >
                  {hero.title}
                </h1>
                <p className="mx-auto mt-5 max-w-xl text-balance text-base leading-7 text-slate-600 sm:text-lg lg:mx-0">
                  {hero.subtitle}
                </p>
                <div className="mt-8 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center lg:justify-start">
                  <Button asChild size="lg" className="h-12 justify-center gap-2 rounded-xl px-6 shadow-lg shadow-amber-900/10">
                    <Link href="/courses">{hero.ctaPrimary}<ArrowRight className="h-4 w-4" /></Link>
                  </Button>
                  {launchSettings.subscriptionsEnabled && (
                    <Button asChild size="lg" variant="outline" className="h-12 justify-center rounded-xl border-amber-300 bg-white/80 px-6 text-slate-800 hover:bg-white">
                      <Link href="/pricing">{hero.ctaSecondary}</Link>
                    </Button>
                  )}
                </div>
                {cheapestStartPrice !== null && (
                  <p className="mt-4 text-xs font-medium text-slate-500">
                    {t("home.hero.priceBadge", { amount: formatSom(cheapestStartPrice, locale) })}
                  </p>
                )}
              </div>

              <div className="animate-fade-up min-w-0" style={{ animationDelay: "120ms" }}>
                <HeroShowcase
                  courseTitle={courses[0] ? localizedField(courses[0], "title", locale) : hero.title}
                  courseDescription={courses[0] ? localizedField(courses[0], "description", locale) : hero.subtitle}
                  imageUrl={hero.imageUrl || courses[0]?.cover_url}
                  labels={{
                    online: t("brand.name"),
                    course: t("home.coursesSection.title"),
                    progress: t("course.curriculum"),
                    video: t("pricing.featVideo"),
                    practice: t("home.features.f1Title"),
                    tagline: t("brand.tagline"),
                    learning: t("home.features.f2Title"),
                    nextStep: t("course.continueLesson"),
                  }}
                />
              </div>
            </div>

            <div className="mt-14 grid grid-cols-3 gap-2 rounded-2xl border border-amber-200/80 bg-white/75 p-3 shadow-sm shadow-amber-900/[0.03] backdrop-blur sm:mt-16 sm:gap-5 sm:p-5 lg:mt-20">
              {(
                [
                  [hero.stat1Value, hero.stat1Label],
                  [hero.stat2Value, hero.stat2Label],
                  [hero.stat3Value, hero.stat3Label],
                ] as const
              ).map(([value, label], index) => (
                <div key={label} className={`min-w-0 px-1 text-center sm:px-3 ${index > 0 ? "border-l border-amber-200" : ""}`}>
                  <p className="text-lg leading-tight font-bold text-balance text-amber-800 sm:text-2xl">{value}</p>
                  <p className="mx-auto mt-1 max-w-[15rem] text-[10px] leading-tight text-balance text-slate-500 sm:text-xs">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {features && visibleOrderedKeys.includes("features") && (
        <section className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
          <h2 className="text-center text-3xl font-bold text-slate-950">{features.title}</h2>
          <div className="mt-10 grid gap-1 overflow-hidden rounded-2xl border border-amber-200 bg-amber-200 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4">
            {features.items.map((f, i) => {
              const Icon = FEATURE_ICONS[i] ?? Sparkles;
              return (
                <div key={f.title} className="flex h-full flex-col bg-white p-6 transition-colors hover:bg-amber-50">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100">
                    <Icon className="h-5 w-5 text-amber-700" />
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-slate-950">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {coursesCarousel && visibleOrderedKeys.includes("courses_carousel") && (
        <section id="courses" className="border-y border-amber-200 bg-white py-10 sm:py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <h2 className="text-3xl font-bold text-slate-950">{coursesCarousel.title}</h2>
              <p className="max-w-xl text-slate-600">{coursesCarousel.subtitle}</p>
            </div>

            {!courses.length && (
              <p className="mt-8 text-center text-slate-500">{t("home.coursesSection.empty")}</p>
            )}

            {courses.length > 0 && (
              <CourseCarousel>
                {courses.map((course) => (
                  <Link
                    key={course.id}
                    href={`/courses/${course.slug}`}
                    className="group block w-[300px] shrink-0 snap-start overflow-hidden rounded-2xl border border-amber-200 bg-white transition-all duration-300 hover:-translate-y-1.5 hover:border-amber-400 hover:shadow-xl hover:shadow-amber-900/10"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-amber-50">
                      {course.cover_url ? (
                        <Image
                          src={course.cover_url}
                          alt=""
                          fill
                          sizes="300px"
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center">
                          <ImageOff className="h-8 w-8 text-amber-300" />
                        </div>
                      )}
                    </div>
                    <div className="p-5">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-mono">
                          {course.duration_months} {t("home.coursesSection.months")}
                        </span>
                      </div>
                      <h3 className="mt-2 line-clamp-1 font-semibold text-slate-950 transition-colors group-hover:text-amber-700">
                        {localizedField(course, "title", locale)}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                        {localizedField(course, "description", locale)}
                      </p>
                      <div className="mt-4 flex items-center justify-between border-t border-amber-100 pt-4">
                        <div>
                          {course.price_start > 0 && (
                            <p className="text-sm font-semibold text-amber-800">
                              {formatSom(course.price_start, locale)}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 px-2.5 text-[11px] font-semibold text-amber-900 transition-colors group-hover:bg-amber-500 group-hover:text-slate-950 sm:px-3 sm:text-xs">
                          {t("home.coursesSection.viewCourse")}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </CourseCarousel>
            )}

            <div className="mt-8 flex justify-center">
              <Button
                asChild
                size="lg"
                className="border border-slate-300 bg-white text-slate-800 hover:bg-slate-100"
              >
                <Link href="/courses">{t("home.coursesSection.viewAll")}</Link>
              </Button>
            </div>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
        <div className="text-center">
          <h2 className="text-3xl font-bold text-slate-950">{t("home.paths.title")}</h2>
          <p className="mx-auto mt-2 max-w-xl text-slate-600">{t("home.paths.subtitle")}</p>
        </div>
        <div className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-2">
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-white p-8">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
              <Rocket className="h-5 w-5 text-amber-700" />
            </span>
            <h3 className="text-lg font-semibold text-slate-950">{t("home.paths.path1Title")}</h3>
            <p className="text-sm text-slate-600">{t("home.paths.path1Desc")}</p>
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-white p-8">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
              <Briefcase className="h-5 w-5 text-amber-700" />
            </span>
            <h3 className="text-lg font-semibold text-slate-950">{t("home.paths.path2Title")}</h3>
            <p className="text-sm text-slate-600">{t("home.paths.path2Desc")}</p>
          </div>
        </div>
      </section>

      {testimonials && visibleOrderedKeys.includes("testimonials") && (
        <section className="mx-auto max-w-6xl px-4 py-10 sm:py-16">
          <div className="text-center">
            <h2 className="text-3xl font-bold text-slate-950">{testimonials.title}</h2>
            <p className="mt-2 text-slate-600">{testimonials.subtitle}</p>
          </div>
          <div className="mt-10 grid gap-5 sm:mt-12 sm:grid-cols-3">
            {testimonials.items.map((item) => (
              <div
                key={item.name}
                className="rounded-2xl border border-amber-200 bg-white p-6 transition-transform duration-300 hover:-translate-y-1.5 hover:shadow-lg hover:shadow-amber-900/10"
              >
                <div className="flex gap-0.5 text-amber-500">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                  ))}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">&ldquo;{item.quote}&rdquo;</p>
                <div className="mt-5 flex items-center gap-3 border-t border-amber-100 pt-4">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                    {item.name.charAt(0)}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-950">{item.name}</p>
                    <p className="text-xs text-slate-500">{item.role}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {(pricingTeaser || guarantee) && (
        <section className="border-y border-amber-200 bg-white px-4 py-10 sm:py-16">
          <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2">
            {launchSettings.subscriptionsEnabled && pricingTeaser && visibleOrderedKeys.includes("pricing_teaser") && (
              <div className="flex flex-col items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-8">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
                  <Wallet className="h-5 w-5 text-amber-700" />
                </span>
                <h2 className="text-xl font-bold text-slate-950">{pricingTeaser.title}</h2>
                <p className="text-sm text-slate-600">{pricingTeaser.subtitle}</p>
                <Button asChild className="mt-2">
                  <Link href="/pricing">{pricingTeaser.cta}</Link>
                </Button>
              </div>
            )}
            {guarantee && visibleOrderedKeys.includes("guarantee") && (
              <div className="flex flex-col items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-8">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15">
                  <ShieldCheck className="h-5 w-5 text-amber-700" />
                </span>
                <h2 className="text-xl font-bold text-slate-950">{guarantee.title}</h2>
                <p className="text-sm text-slate-600">{guarantee.desc}</p>
              </div>
            )}
          </div>
        </section>
      )}

      {faq && visibleOrderedKeys.includes("faq") && (
        <section className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
          {/* FAQPage structured data — the same Q&A content rendered below,
              given to search engines/AI crawlers as clean facts instead of
              copy they'd have to parse out of the <details> markup. */}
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
          <h2 className="text-center text-3xl font-bold text-slate-950">{faq.title}</h2>
          <div className="mt-10 divide-y divide-amber-200 rounded-2xl border border-amber-200 bg-white">
            {faq.items.map((item, i) => (
              <details key={i} className="group p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-slate-950">
                  {item.q}
                  <span className="text-amber-600 transition-transform group-open:rotate-45">＋</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {gallery && gallery.items.length > 0 && visibleOrderedKeys.includes("gallery") && (
        <section className="border-t border-amber-200 bg-white py-10 sm:py-16">
          <div className="mx-auto max-w-6xl px-4">
            <div className="text-center">
              <h2 className="text-3xl font-bold text-slate-950">{gallery.title}</h2>
              <p className="mt-2 text-slate-600">{gallery.subtitle}</p>
            </div>
            <CourseCarousel>
              {gallery.items.map((item, i) => (
                <div
                  key={i}
                  className="relative aspect-[4/5] w-[240px] shrink-0 snap-start overflow-hidden rounded-2xl border border-amber-200 bg-amber-50"
                >
                  <Image src={item.imageUrl} alt={item.caption} fill sizes="240px" className="object-cover" />
                  {item.caption && (
                    <p className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-xs font-medium text-white">
                      {item.caption}
                    </p>
                  )}
                </div>
              ))}
            </CourseCarousel>
          </div>
        </section>
      )}
    </div>
  );
}
