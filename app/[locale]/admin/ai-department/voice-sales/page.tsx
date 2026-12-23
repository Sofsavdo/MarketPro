import { PhoneCall, Radio, ShieldCheck, TriangleAlert } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { getElevenLabsStatus, listCampaignCalls, listCampaigns } from "@/lib/voice-sales/elevenlabs";
import { manageVoiceCampaign } from "@/lib/voice-sales/actions";
import { VoiceCampaignForm } from "@/components/admin/voice-campaign-form";
import { VoiceAgentPlayground } from "@/components/admin/voice-agent-playground";
import { VoiceQaFeedbackForm } from "@/components/admin/voice-qa-feedback-form";
import { VoiceAgentProvisionForm } from "@/components/admin/voice-agent-provision-form";
import { VoiceCallReview } from "@/components/admin/voice-call-review";

export const dynamic = "force-dynamic";

type VoiceCampaignRow = {
  campaign_id?: string;
  id?: string;
  call_name?: string;
  name?: string;
  status?: string;
  campaign_status?: string;
  counts?: { leads?: number; terminal_leads?: number };
};
type VoiceCallRow = {
  intent_id?: string;
  conversation_id?: string | null;
  conversationId?: string | null;
  phone_number?: string | null;
  intent_type?: string | null;
  call_result?: string | null;
  status?: string | null;
  outcome?: string | null;
};

export default async function VoiceSalesPage() {
  await requireAdmin();
  const admin = await createAdminClient();
  const status = await getElevenLabsStatus();
  const [leadsResult, campaignsResult] = await Promise.all([
    admin.from("profiles").select("id, full_name, phone", { count: "exact" })
      .eq("voice_call_consent", true).is("voice_call_opted_out_at", null)
      .not("phone", "is", null).order("created_at", { ascending: false }).limit(100),
    status.configured ? listCampaigns().then((data) => ({ data: data as VoiceCampaignRow[], error: null })).catch((error) => ({ data: [] as VoiceCampaignRow[], error })) : Promise.resolve({ data: [] as VoiceCampaignRow[], error: null }),
  ]);
  const leads = leadsResult.data;
  const count = leadsResult.count;
  const campaigns = campaignsResult.data.slice(0, 12);
  const calls = await Promise.all(campaigns.slice(0, 4).map((campaign) => {
    const id = campaign.campaign_id ?? campaign.id;
    return id ? listCampaignCalls(id).then((rows) => ({ id, rows: rows as VoiceCallRow[], error: null })).catch((error) => ({ id, rows: [] as VoiceCallRow[], error })) : Promise.resolve({ id: "", rows: [] as VoiceCallRow[], error: null });
  }));
  const recentCalls = calls.flatMap((group) => group.rows.map((call) => ({ ...call, campaignId: group.id }))).slice(0, 18);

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
          <div className="mt-4"><VoiceCampaignForm leads={leads ?? []} disabled={!status.phoneReady || Boolean(leadsResult.error)} /></div>
        </div>
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-emerald-400" /><h3 className="font-semibold text-white">Rozilik va xavfsizlik</h3></div>
          <p className="mt-3 text-sm leading-6 text-slate-400">Ro‘yxatdan o‘tishda qo‘ng‘iroq roziligi alohida va ixtiyoriy saqlanadi. Profil sahifasida qaytarish mumkin; kampaniyadan oldin serverda yana tekshiriladi. “Qo‘ng‘iroq qilmang” so‘rovida Campaign Manager stop qoidasi ishlaydi.</p>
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

      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="font-semibold text-white">ElevenLabs kampaniyalari</h3>
        {campaignsResult.error ? <p className="mt-3 text-sm text-rose-300">Kampaniyalarni olishda xato: {campaignsResult.error instanceof Error ? campaignsResult.error.message : "API xatosi"}</p> : campaigns.length ? (
          <div className="mt-3 divide-y divide-slate-800">{campaigns.map((campaign, index) => {
            const campaignId = campaign.campaign_id ?? campaign.id;
            const state = campaign.status ?? campaign.campaign_status ?? "draft";
            return <div key={campaignId ?? index} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0"><p className="truncate text-slate-200">{campaign.call_name ?? campaign.name ?? campaignId ?? "Kampaniya"}</p><p className="mt-1 text-xs text-slate-500">{campaign.counts?.leads ?? "—"} lead · {campaign.counts?.terminal_leads ?? 0} yakunlangan</p></div>
              <div className="flex items-center gap-2"><span className="text-slate-400">{state}</span>
                {campaignId && (state === "active" || state === "running") && <CampaignAction id={campaignId} action="pause" label="To‘xtatib turish" />}
                {campaignId && state === "paused" && <CampaignAction id={campaignId} action="resume" label="Davom ettirish" />}
                {campaignId && !["completed", "stopped", "failed", "stopping"].includes(state) && <CampaignAction id={campaignId} action="stop" label="Bekor qilish" danger />}
              </div>
            </div>;
          })}</div>
        ) : <p className="mt-3 text-sm text-slate-500">Hozircha kampaniya yo‘q.</p>}
      </section>
      {recentCalls.length > 0 && <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h3 className="font-semibold text-white">So‘nggi qo‘ng‘iroqlar</h3>
        <p className="mt-1 text-xs text-slate-500">Yozuv va transkript ElevenLabs suhbat identifikatori mavjud, audio retention yoqilgan qo‘ng‘iroqlarda chiqadi.</p>
        <div className="mt-3 divide-y divide-slate-800">{recentCalls.map((call, index) => {
          const conversationId = call.conversation_id ?? call.conversationId;
          return <div key={call.intent_id ?? `${call.campaignId}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <span className="text-slate-300">{call.phone_number ?? "Raqam yashirilgan"}</span>
            <span className="text-slate-500">{call.intent_type === "initial" ? "Birinchi qo‘ng‘iroq" : call.intent_type ?? "Qo‘ng‘iroq"}</span>
            <span className={call.call_result === "answered" ? "text-emerald-300" : "text-slate-400"}>{call.call_result ?? call.status ?? call.outcome ?? "navbatda"}</span>
            {conversationId && <VoiceCallReview conversationId={conversationId} />}
          </div>;
        })}</div>
      </section>}
    </div>
  );
}

function StatusCard({ label, value, ready }: { label: string; value: string; ready: boolean }) {
  return <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="text-xs uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-1 break-words text-sm ${ready ? "text-emerald-300" : "text-amber-200"}`}>{value}</p></div>;
}

function CampaignAction({ id, action, label, danger = false }: { id: string; action: "pause" | "resume" | "stop"; label: string; danger?: boolean }) {
  return <form action={manageVoiceCampaign}>
    <input type="hidden" name="campaignId" value={id} />
    <input type="hidden" name="campaignAction" value={action} />
    <button className={`rounded-md border px-2 py-1 text-xs ${danger ? "border-rose-900/60 text-rose-300 hover:bg-rose-500/10" : "border-slate-700 text-slate-300 hover:bg-slate-800"}`}>{label}</button>
  </form>;
}
