import { CheckCircle2, Settings2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { saveAcademyLaunchSettings } from "@/lib/academy/admin-actions";
import { createAdminClient } from "@/lib/supabase/server";
import { getCourseSaleReadiness } from "@/lib/lms/course-readiness";
import { FIRST_VISIT_OFFER_REGULAR_PRICE, FIRST_VISIT_OFFER_SALE_PRICE, FIRST_VISIT_OFFER_SLUG } from "@/lib/offers/first-visit-config";

export default async function LaunchSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const [settings, query, courseResult] = await Promise.all([
    getAcademyLaunchSettings(),
    searchParams,
    (async () => {
      const admin = await createAdminClient();
      return admin
        .from("courses")
        .select("id, title_uz, price_start, is_published")
        .eq("slug", FIRST_VISIT_OFFER_SLUG)
        .maybeSingle();
    })(),
  ]);
  const offerCourse = courseResult.data;
  const readiness = offerCourse ? await getCourseSaleReadiness(offerCourse.id) : null;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-7 flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-amber-300/15 bg-amber-300/[0.07] text-amber-200">
          <Settings2 className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-amber-300 uppercase">Start rejimi</p>
          <h1 className="mt-1 text-2xl font-bold text-white sm:text-3xl">Sotuv va xizmat sozlamalari</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
            O‘quvchi uchun hozirgi taklifni boshqaring. Start tarifi doim mavjud; qolgan tariflar, obuna va jonli darslarni kerak bo‘lganda yoqasiz.
          </p>
        </div>
      </div>

      {query.saved && (
        <div role="status" className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.07] p-3 text-sm text-emerald-200">
          <CheckCircle2 className="h-4 w-4" /> Sozlamalar saqlandi va saytda yangilandi.
        </div>
      )}
      {query.error && (
        <div role="alert" className="mb-5 rounded-xl border border-rose-400/20 bg-rose-400/[0.07] p-3 text-sm text-rose-200">
          {query.error === "telegram" ? "Telegram manzili https://t.me/... ko‘rinishida bo‘lishi kerak." : query.error === "benefit" ? "Har bir tarif uchun 1–500 belgidan iborat farq yozing." : "Saqlashda xato bo‘ldi. Birozdan keyin qayta urinib ko‘ring."}
        </div>
      )}

      <section className="mb-5 rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-white">Birinchi tashrif taklifi</h2>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              Nashr qilingan Uzum Market kursiga: birinchi tashrifdan 2 soat ichida {FIRST_VISIT_OFFER_SALE_PRICE.toLocaleString("uz-UZ")} so‘m, keyin {FIRST_VISIT_OFFER_REGULAR_PRICE.toLocaleString("uz-UZ")} so‘m. Dars auditi holati sotuvni to‘smaydi.
            </p>
          </div>
          {offerCourse && (
            <Link href={`/admin/courses/${offerCourse.id}`} className="text-sm font-medium text-amber-300 hover:text-amber-200">
              Kurs darslarini ochish →
            </Link>
          )}
        </div>

        {!offerCourse ? (
          <p role="status" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200">
            Uzum Market kursi topilmadi. Kurs slug’i `uzum-market` ekanini tekshiring.
          </p>
        ) : !offerCourse.is_published ? (
          <p role="status" className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            {offerCourse.title_uz}: kurs nashr qilinmagan. Nashr qilingach, dars tayyorgarligi tekshiriladi.
          </p>
        ) : offerCourse.price_start !== FIRST_VISIT_OFFER_REGULAR_PRICE ? (
          <p role="status" className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            Start narxi {offerCourse.price_start.toLocaleString("uz-UZ")} so‘m. Taklif ishlashi uchun Uzum Market kursining Start narxini {FIRST_VISIT_OFFER_REGULAR_PRICE.toLocaleString("uz-UZ")} so‘m qilib saqlang.
          </p>
        ) : readiness?.lookupFailed ? (
          <p role="status" className="mt-4 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200">
            Dars tayyorgarligini tekshirib bo‘lmadi. Birozdan keyin qayta oching.
          </p>
        ) : readiness?.ready ? (
          <p role="status" className="mt-4 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-4 py-3 text-sm text-emerald-200">
            Kurs nashr qilingan va narxi to‘g‘ri. Taklif mehmonlar uchun ochiq: birinchi tashrifda 2 soatlik timer ko‘rinadi.
          </p>
        ) : (
          <div role="status" className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            <p>
              Kurs nashr qilingan va narxi to‘g‘ri. Taklif mehmonlar uchun ochiq; admin hisobida timer ko‘rinmaydi. Kontent bazasi tekshiruvi {readiness?.readyLessons ?? 0}/{readiness?.totalLessons ?? 0} ta darsni tayyor deb topdi.
            </p>
            {readiness && readiness.totalLessons === 0 ? (
              <p className="mt-2 text-amber-200/80">Kursga avval modul va darslar qo‘shing.</p>
            ) : readiness && readiness.missingLessons.length > 0 ? (
              <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
                {readiness.missingLessons.slice(0, 20).map((lesson) => (
                  <li key={lesson.id}>
                    <Link href={`/admin/lessons/${lesson.id}`} className="underline decoration-amber-300/40 underline-offset-2 hover:text-white">
                      {lesson.title}
                    </Link>
                  </li>
                ))}
                {readiness.missingLessons.length > 20 && (
                  <li className="text-amber-200/80">Yana {readiness.missingLessons.length - 20} ta dars…</li>
                )}
              </ul>
            ) : null}
          </div>
        )}
      </section>

      <form action={saveAcademyLaunchSettings} className="space-y-5">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Tariflar</h2>
          <p className="mt-1 text-sm text-slate-400">Hozir faqat Start ko‘rsatiladi. Keyingi tariflarni tayyor bo‘lganda yoqing.</p>
          <div className="mt-4 rounded-xl border border-emerald-400/10 bg-emerald-400/[0.04] p-4">
            <p className="text-sm font-semibold text-white">Start · hozir sotuvda</p>
            <p className="mt-1 text-xs leading-5 text-slate-400">Yagona faol tarif. Narxni Uzum Market kursini tahrirlash sahifasidan boshqaring.</p>
          </div>
          <details className="mt-3 rounded-xl border border-slate-800 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-300">Keyingi tariflarni sozlash</summary>
          <div className="mt-4 space-y-3">
            {([
              ["standard_enabled", "Standart", settings.enabledCourseTiers.includes("standard")],
              ["pro_enabled", "Pro", settings.enabledCourseTiers.includes("pro")],
            ] as const).map(([name, label, checked]) => (
              <label key={name} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800 p-4 hover:border-slate-700">
                <span>
                  <span className="block text-sm font-semibold text-white">{label}</span>
                  <span className="mt-1 block text-xs text-slate-400">Yoqilganda tarif narxi va tavsifi kurs xarid oynasida ko‘rinadi.</span>
                </span>
                <input type="checkbox" name={name} defaultChecked={checked} className="h-5 w-5 accent-amber-400" />
              </label>
            ))}
          </div>

          <h3 className="mt-6 text-sm font-semibold text-white">Tariflar farqi</h3>
          <p className="mt-1 text-xs text-slate-400">Bu tavsif xarid oynasida ko‘rsatiladi; tarif yoqilmaguncha o‘quvchiga chiqmaydi.</p>
          <div className="mt-3 grid gap-3">
            {([
              ["benefit_start", "Start", settings.tierBenefits.start],
              ["benefit_standard", "Standart", settings.tierBenefits.standard],
              ["benefit_pro", "Pro", settings.tierBenefits.pro],
            ] as const).map(([name, label, value]) => (
              <label key={name} className="block text-xs font-medium text-slate-300">
                {label}
                <textarea name={name} defaultValue={value} maxLength={500} rows={2} required className="mt-1.5 w-full resize-y rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-400" />
              </label>
            ))}
          </div>
          </details>
        </section>

        <details className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <summary className="cursor-pointer list-none font-semibold text-white">Keyingi bosqichlar <span className="ml-2 text-xs font-normal text-slate-500">obuna, jonli dars va bo‘lib to‘lash</span></summary>
          <p className="mt-2 text-xs leading-5 text-slate-500">Hozirgi Start sotuviga ta’sir qilmaydi. Kerak bo‘lganda funksiyalarni shu yerdan yoqing.</p>
          <div className="mt-4 space-y-3">
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800 p-4 hover:border-slate-700">
              <span>
                <span className="block text-sm font-semibold text-white">Obuna tariflari</span>
                <span className="mt-1 block text-xs text-slate-400">Yoqilganda oylik va yillik obuna sahifada ko‘rinadi.</span>
              </span>
              <input type="checkbox" name="subscriptions_enabled" defaultChecked={settings.subscriptionsEnabled} className="h-5 w-5 accent-amber-400" />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800 p-4 hover:border-slate-700">
              <span>
                <span className="block text-sm font-semibold text-white">Jonli dars jadvali</span>
                <span className="mt-1 block text-xs text-slate-400">O‘chirilganda menyu, jadval va darsga to‘g‘ridan-to‘g‘ri havolalar yashiriladi.</span>
              </span>
              <input type="checkbox" name="live_sessions_enabled" defaultChecked={settings.liveSessionsEnabled} className="h-5 w-5 accent-amber-400" />
            </label>
          </div>
          <h3 className="mt-6 font-semibold text-white">Bo‘lib to‘lash</h3>
          <p className="mt-1 text-sm leading-6 text-slate-400">Start tarifi uchun bo‘lib to‘lash yoqilmaydi. Yuqori tarifni yoqqaningizdan keyin shu tarifga ruxsat bering.</p>
          <div className="mt-4 space-y-3">
            {([
              ["installment_standard_enabled", "Standart", settings.installmentEnabledTiers.includes("standard")],
              ["installment_pro_enabled", "Pro", settings.installmentEnabledTiers.includes("pro")],
            ] as const).map(([name, label, checked]) => (
              <label key={name} className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-800 p-4 hover:border-slate-700">
                <span>
                  <span className="block text-sm font-semibold text-white">{label} tarifida ruxsat</span>
                  <span className="mt-1 block text-xs text-slate-400">O‘chiq tursa, ushbu tarif uchun yangi reja tuzilmaydi.</span>
                </span>
                <input type="checkbox" name={name} defaultChecked={checked} className="h-5 w-5 accent-amber-400" />
              </label>
            ))}
          </div>
        </details>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Telegram yordam</h2>
          <p className="mt-1 text-sm leading-6 text-slate-400">Bu havola o‘quvchi kabineti va dars sahifasida chiqadi. Yopiq guruh uchun Telegram bergan taklif havolasini kiriting.</p>
          <label className="mt-4 block text-xs font-medium text-slate-300">
            Telegram guruh yoki yordam manzili
            <input type="url" name="support_telegram_url" defaultValue={settings.supportTelegramUrl} required placeholder="https://t.me/+..." className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-amber-400" />
          </label>
        </section>

        <button type="submit" className="min-h-11 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300">Sozlamalarni saqlash</button>
      </form>
    </div>
  );
}
