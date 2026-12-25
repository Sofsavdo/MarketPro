import { CheckCircle2, Settings2 } from "lucide-react";
import { getAcademyLaunchSettings } from "@/lib/academy/launch-settings";
import { saveAcademyLaunchSettings } from "@/lib/academy/admin-actions";

export default async function LaunchSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; error?: string }>;
}) {
  const [settings, query] = await Promise.all([getAcademyLaunchSettings(), searchParams]);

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

      <form action={saveAcademyLaunchSettings} className="space-y-5">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Tariflar</h2>
          <p className="mt-1 text-sm text-slate-400">Hozir faqat Start ko‘rsatiladi. Keyingi tariflarni tayyor bo‘lganda yoqing.</p>
          <div className="mt-4 space-y-3">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-4">
              <div>
                <p className="text-sm font-semibold text-white">Start · doim yoqilgan</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">Kurs sahifasidagi Start narxi olinadi. Narxni har bir kursni tahrirlash bo‘limidan o‘zgartiring.</p>
              </div>
              <span className="rounded-full bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-300">Yoqilgan</span>
            </div>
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
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Keyingi bosqichlar</h2>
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
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Bo‘lib to‘lash</h2>
          <p className="mt-1 text-sm leading-6 text-slate-400">Start tarifi uchun bo‘lib to‘lash yoqilmaydi. Faqat yuqori tariflardan keraklisiga admin ruxsat beradi. O‘chirilgan tariflarda yangi bo‘lib to‘lash rejasini rasmiylashtirib bo‘lmaydi.</p>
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
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 sm:p-6">
          <h2 className="font-semibold text-white">Telegram yordam</h2>
          <p className="mt-1 text-sm leading-6 text-slate-400">O‘quvchi dars sahifasidan administrator bilan bog‘lanadi. Guruh havolasi tayyor bo‘lsa shu yerga kiriting.</p>
          <label className="mt-4 block text-xs font-medium text-slate-300">
            Telegram guruh yoki yordam manzili
            <input type="url" name="support_telegram_url" defaultValue={settings.supportTelegramUrl} required placeholder="https://t.me/..." className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 text-sm text-white outline-none focus:border-amber-400" />
          </label>
        </section>

        <button type="submit" className="min-h-11 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300">Sozlamalarni saqlash</button>
      </form>
    </div>
  );
}
