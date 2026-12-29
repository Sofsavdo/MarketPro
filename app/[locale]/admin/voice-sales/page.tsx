import { PhoneCall, Radio, ShieldCheck, TriangleAlert } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { getElevenLabsStatus } from "@/lib/voice-sales/elevenlabs";
import { VoiceCampaignForm } from "@/components/admin/voice-campaign-form";
import { VoiceAgentPlayground } from "@/components/admin/voice-agent-playground";
import { VoiceQaFeedbackForm } from "@/components/admin/voice-qa-feedback-form";
import { VoiceAgentProvisionForm } from "@/components/admin/voice-agent-provision-form";
import { VoiceCampaignHistory } from "@/components/admin/voice-campaign-history";
import { ColdLeadImportForm } from "@/components/admin/cold-lead-import-form";

export const dynamic = "force-dynamic";

export default async function VoiceSalesPage() {
  await requireAdmin();
  const admin = await createAdminClient();
  const [status, leadsResult, prospectsResult] = await Promise.all([
    getElevenLabsStatus(),
    admin.from("profiles").select("id, full_name, phone", { count: "exact" })
      .eq("voice_call_consent", true).is("voice_call_opted_out_at", null)
      .not("phone", "is", null).order("created_at", { ascending: false }).limit(100),
    admin.from("voice_sales_prospects").select("id, full_name, phone, voice_call_consent_at, voice_call_consent_source")
      .eq("voice_call_consent", true).is("voice_call_opted_out_at", null).order("created_at", { ascending: false }).limit(200),
  ]);
  const leads = leadsResult.data;
  const count = leadsResult.count;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-amber-500/10 p-2.5 text-amber-400"><PhoneCall className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-white">Izdosh AI ovozli sotuv</h2>
            <p className="mt-1 text-sm text-slate-400">ElevenLabs Campaign Manager orqali rozilikli leadlarga chiqish qo‘ng‘irog‘i.</p>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs ${status.agentReady ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
            {status.phoneReady ? "Telefon qo‘ng‘irog‘iga tayyor" : status.agentReady ? "Brauzer testi tayyor · telefon raqami ulanmagan" : "Agent yaratish kerak"}
          </span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <StatusCard label="API kalit" value={status.configured ? "Ulangan" : "ELEVENLABS_API_KEY yo‘q"} ready={status.configured} />
          <StatusCard label="Agent" value={status.agentReady ? `${status.agentName || "Agent"} · ${status.agentId}` : status.error || "Tekshirib bo‘lmadi"} ready={status.agentReady} />
          <StatusCard label="Telefon liniyasi" value={status.phoneReady ? `${status.phoneNumber || "Raqam"} · ${status.inboundReady ? "kiruvchi + chiquvchi" : "chiquvchi only"}` : "Ulanmagan · brauzer testiga kerak emas"} ready={status.phoneReady} />
        </div>
        <VoiceAgentProvisionForm configured={status.configured} ready={status.agentReady} />
        {!status.phoneReady && <p className="mt-4 flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm text-amber-200"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> Telefon liniyasi faqat real kiruvchi yoki chiquvchi telefon qo‘ng‘iroqlari uchun kerak. Agent yaratilgan bo‘lsa, pastdagi real-time brauzer testini hoziroq mikrofon bilan sinashingiz mumkin. Telefon orqali qo‘ng‘iroq qilish uchun ElevenLabs’ga SIP/Twilio liniyasini ulang yoki tasdiqlangan Twilio raqamini import qiling; bir nechta raqam bo‘lsa <code>ELEVENLABS_PHONE_NUMBER_ID</code> ni belgilang.</p>}
        {status.error?.toLowerCase().includes("not found") && <p className="mt-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-sm text-rose-200">Ko‘rsatilgan agent ushbu API key workspace’ida topilmadi. Yuqoridagi tugma bilan Izdosh agentini avtomatik yarating.</p>}
        {status.phoneReady && !status.inboundReady && <p className="mt-4 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3 text-sm text-sky-200">Bu Caller ID chiquvchi qo‘ng‘iroqlarda ishlaydi. Mijoz shu raqamga qayta qo‘ng‘iroq qilsa, AI javob bermaydi; inbound uchun agentga biriktirilgan SIP yoki voice raqam kerak.</p>}
        {status.error && <p className="mt-3 text-sm text-rose-300">Ulanish xatosi: {status.error}</p>}
        {status.phoneError && <p className="mt-2 text-sm text-amber-300">Telefon liniyasini tekshirish: {status.phoneError}</p>}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="font-semibold text-white">Chiquvchi kampaniya</h3><p className="mt-1 text-sm text-slate-400">Rozilik bergan, raqami to‘g‘ri leadlargagina qo‘ng‘iroq.</p></div>
            <Radio className="h-5 w-5 text-amber-400" />
          </div>
          {leadsResult.error && <p className="mt-4 rounded-lg border border-rose-900/60 bg-rose-500/5 p-3 text-sm text-rose-300">Ovozli rozilik ustunlari live bazada yo‘q. Supabase Dashboard → SQL Editor’da repodagi <code>supabase/migrations/202612230001_voice_sales_consent.sql</code> faylini bir marta ishga tushiring, so‘ng sahifani yangilang.</p>}
          <div className="mt-4"><VoiceCampaignForm leads={leads ?? []} prospects={prospectsResult.data ?? []} disabled={!status.phoneReady || Boolean(leadsResult.error)} /></div>
          {prospectsResult.error && <p className="mt-3 text-xs text-amber-300">Sovuq baza migratsiyasi hali qo‘llanmagan. Import uchun `supabase/migrations/202612240003_voice_sales_prospects.sql` ni Supabase SQL Editor’da bajaring.</p>}
          <div className="mt-5 border-t border-slate-800 pt-5">
            <h4 className="font-semibold text-white">Sovuq baza (CSV)</h4>
            <p className="mt-1 text-xs leading-5 text-slate-400">Faqat reklama qo‘ng‘irog‘i va audioyozuvga oldindan yozma/elektron rozilik bergan kontaktlarni import qiling. Har qatorda rozilik sanasi va manbasi bo‘lishi shart.</p>
            <ColdLeadImportForm disabled={!status.phoneReady} />
          </div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-400" /><h3 className="font-semibold text-white">Rozilik va xavfsizlik</h3></div>
          <p className="mt-3 text-sm leading-6 text-slate-400">Import qilingan sovuq kontakt ham faqat reklama qo‘ng‘irog‘i va yozuvga oldindan roziligi hujjatlashtirilgan bo‘lsa kampaniyaga qo‘shiladi. Rozilikni qaytarish yoki “qo‘ng‘iroq qilmang” so‘rovi kelganda raqamni darhol suppression ro‘yxatiga kiriting.</p>
          <p className="mt-3 text-sm leading-6 text-amber-200/80">Yozuvlar chiqishi uchun ElevenLabs’da audio recording yoqilgan va retention muddati belgilangan bo‘lishi kerak. ROP audio talaffuz/ohangni Gemini orqali, transcriptni esa matn asosida tahlil qiladi. Rozilik Google Gemini AI tahlilini ham ochiq ko‘rsatadi; avvalgi roziliklarni qayta tasdiqlatish uchun migration ularni bekor qiladi.</p>
          <p className="mt-3 text-sm text-slate-500">Rozilik bergan raqamlar: <strong className="text-white">{count ?? 0}</strong></p>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 sm:p-6">
        <div className="mb-4"><h3 className="font-semibold text-white">Agentni mijozdek sinab ko‘ring</h3><p className="mt-1 text-sm text-slate-400">Mikrofonda o‘zbekcha, ruscha va aralash gapiring; “aaa”, “haligi” kabi to‘ldiruvchi so‘zlar, narx e’tirozi va qayta so‘rash holatlarini ham tekshiring.</p></div>
        <VoiceAgentPlayground agentId={status.agentId} />
        <div className="mt-5 rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <h4 className="mb-3 text-sm font-semibold text-white">Topilgan xatoni qayd qilish</h4>
          <VoiceQaFeedbackForm />
        </div>
      </section>

      <VoiceCampaignHistory configured={status.configured} />
    </div>
  );
}

function StatusCard({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="text-xs uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1 break-words text-sm ${ready ? "text-emerald-300" : "text-amber-200"}`}>{value}</p></div>;
}
