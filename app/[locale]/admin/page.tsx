import { createAdminClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { ScrollFadeX } from "@/components/admin/scroll-fade-x";
import { moveCourse } from "@/lib/lms/admin-actions";
import { formatSom } from "@/lib/utils";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { ArrowUpRight, BookOpen, ChevronUp, ChevronDown, CirclePlus, Eye, FilePenLine } from "lucide-react";

export default async function AdminCoursesPage() {
  const supabase = await createAdminClient();
  const [{ data: courses }, launchSettings] = await Promise.all([
    supabase.from("courses").select("*").order("order_index", { ascending: true }),
    getAcademyLaunchSettings(),
  ]);
  const allCourses = courses ?? [];
  const visibleTiers = [
    { label: "Start", key: "price_start" as const },
    ...(launchSettings.enabledCourseTiers.includes("standard") ? [{ label: "Standart", key: "price_standard" as const }] : []),
    ...(launchSettings.enabledCourseTiers.includes("pro") ? [{ label: "Pro", key: "price_pro" as const }] : []),
  ];
  const publishedCount = allCourses.filter((course) => course.is_published).length;
  const draftCount = allCourses.length - publishedCount;

  return (
    <div>
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-amber-300 uppercase">
            <BookOpen className="h-3.5 w-3.5" /> Kontent boshqaruvi
          </div>
          <h1>Kurslar</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Kurs mazmuni, tariflari va saytdagi ko‘rinishini shu yerdan boshqaring.</p>
        </div>
        <Link
          href="/admin/courses/new"
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-amber-950/20 transition hover:-translate-y-0.5 hover:bg-amber-300"
        >
          <CirclePlus className="h-4 w-4" /> Yangi kurs
        </Link>
      </div>

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Jami kurslar", value: allCourses.length, icon: BookOpen, tone: "amber" },
          { label: "Saytda ko‘rinadi", value: publishedCount, icon: Eye, tone: "emerald" },
          { label: "Qoralama", value: draftCount, icon: FilePenLine, tone: "slate" },
        ].map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-slate-400">{label}</p>
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone === "amber" ? "bg-amber-300/10 text-amber-200" : tone === "emerald" ? "bg-emerald-300/10 text-emerald-200" : "bg-white/[0.06] text-slate-300"}`}><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-3 text-2xl font-bold tracking-tight text-white">{value}</p>
          </div>
        ))}
      </div>

      {!allCourses.length ? (
        <div className="mt-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-16 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/15 bg-amber-300/[0.07] text-amber-200"><BookOpen className="h-6 w-6" /></span>
          <h2 className="mt-5 text-lg font-semibold text-white">Hali kurs yaratilmagan</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">Birinchi kursni yarating, darslarni joylang va tayyor bo‘lgach saytda chop eting.</p>
          <Link href="/admin/courses/new" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-300">Kurs yaratish <ArrowUpRight className="h-4 w-4" /></Link>
        </div>
      ) : (
      <div className="mt-6">
       <div className="grid gap-3 md:hidden">
        {allCourses.map((course, i) => (
          <article key={course.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/admin/courses/${course.id}`} className="block break-words font-semibold leading-5 text-white hover:text-amber-200">
                  {course.title_uz}
                </Link>
                <span className="mt-1 block break-all text-[11px] text-slate-500">{course.slug}</span>
              </div>
              <Badge variant={course.is_published ? "default" : "outline"} className="shrink-0">
                {course.is_published ? "Chop etilgan" : "Qoralama"}
              </Badge>
            </div>
            <div className={`mt-4 grid gap-2 rounded-xl border border-white/[0.06] bg-black/10 p-3 ${visibleTiers.length === 1 ? "grid-cols-1" : visibleTiers.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
              {visibleTiers.map(({ label, key }) => (
                <div key={key} className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-1 break-words text-xs font-semibold text-slate-200">{formatSom(course[key])}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-3">
              <div className="flex items-center gap-1">
                <form action={moveCourse.bind(null, course.id, "up")}>
                  <button type="submit" disabled={i === 0} aria-label="Yuqoriga" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-20">
                    <ChevronUp className="h-4 w-4" />
                  </button>
                </form>
                <form action={moveCourse.bind(null, course.id, "down")}>
                  <button type="submit" disabled={i === allCourses.length - 1} aria-label="Pastga" className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-20">
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </form>
              </div>
              <div className="flex items-center gap-3">
                <Link href={`/admin/courses/${course.id}`} className="text-sm font-medium text-amber-300 hover:underline">Tahrirlash</Link>
                <PublishToggle courseId={course.id} isPublished={course.is_published} />
              </div>
            </div>
          </article>
        ))}
       </div>
       <div className="hidden md:block">
       <ScrollFadeX>
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left text-slate-400">
              <th className="py-2 pr-4">Tartib</th>
              <th className="py-2 pr-4">Nomi</th>
              <th className="py-2 pr-4">Narx ({visibleTiers.map((tier) => tier.label).join(" / ")})</th>
              <th className="py-2 pr-4">Holat</th>
              <th className="py-2 pr-4"></th>
            </tr>
          </thead>
          <tbody>
            {allCourses.map((course, i) => (
              <tr key={course.id} className="border-b border-slate-900">
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-1">
                    <form action={moveCourse.bind(null, course.id, "up")}>
                      <button
                        type="submit"
                        disabled={i === 0}
                        aria-label="Yuqoriga"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-20"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </button>
                    </form>
                    <form action={moveCourse.bind(null, course.id, "down")}>
                      <button
                        type="submit"
                        disabled={i === (courses ?? []).length - 1}
                        aria-label="Pastga"
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-20"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </form>
                  </div>
                </td>
                <td className="py-3 pr-4">
                  <Link href={`/admin/courses/${course.id}`} className="block font-semibold text-white hover:text-amber-200">{course.title_uz}</Link>
                  <span className="mt-1 block text-[11px] text-slate-500">{course.slug}</span>
                </td>
                <td className="py-3 pr-4 text-slate-400">{visibleTiers.map(({ key }) => formatSom(course[key])).join(" / ")}</td>
                <td className="py-3 pr-4">
                  <Badge variant={course.is_published ? "default" : "outline"}>
                    {course.is_published ? "Chop etilgan" : "Qoralama"}
                  </Badge>
                </td>
                <td className="py-3 pr-4">
                  <div className="flex items-center gap-3">
                    <Link href={`/admin/courses/${course.id}`} className="text-amber-400 hover:underline">
                      Tahrirlash
                    </Link>
                    <PublishToggle courseId={course.id} isPublished={course.is_published} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
       </ScrollFadeX>
       </div>
      </div>
      )}
    </div>
  );
}
