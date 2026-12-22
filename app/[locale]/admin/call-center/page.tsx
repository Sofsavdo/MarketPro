import { createAdminClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollFadeX } from "@/components/admin/scroll-fade-x";
import { CallCenterSimulator } from "@/components/admin/call-center-simulator";
import { formatDateTime, todayInTashkent } from "@/lib/utils";
import { getDefaultOrg } from "@/lib/call-center/org";
import { formatCcPhone } from "@/lib/call-center/phone";
import { isWithinCallWindow } from "@/lib/call-center/window";
import {
  addCcLead,
  callLeadNow,
  importInstallmentLeads,
  rotateIntakeKey,
  runDispatchNow,
  saveCcSettings,
  setCcLeadStatus,
} from "@/lib/call-center/actions";
import type { CcLeadStatus } from "@/lib/supabase/types";

const STATUS_LABELS: Record<CcLeadStatus, string> = {
  new: "Yangi",
  queued: "Navbatda",
  calling: "Qo'ng'iroqda",
  callback: "Qayta aloqa",
  qualified: "Issiq (saralandi)",
  payment_link_sent: "To'lov havolasi yuborildi",
  handed_to_operator: "Operatorga o'tdi",
  won: "Sotildi",
  lost: "Rad etdi",
  do_not_call: "Qo'ng'iroq qilmang",
  unreachable: "Bog'lanib bo'lmadi",
};

const TEMPERATURE_LABELS = { hot: "issiq", warm: "iliq", cold: "sovuq" } as const;

const inputCls =
  "mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500";

export default async function AdminCallCenterPage({
  searchParams,
}: {
  searchParams: Promise<{ msg?: string; status?: string }>;
}) {
  const { msg, status: statusFilter } = await searchParams;
  const org = await getDefaultOrg();

  if (!org) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-white">AI Call Center</h1>
        <p className="mt-4 text-sm text-slate-400">
          Baza hali tayyor emas: Supabase SQL Editor&apos;da yangilangan{" "}
          <code className="text-amber-400">supabase/schema.sql</code> ni ishga tushiring.
        </p>
      </div>
    );
  }

  const admin = await createAdminClient();
  // Midnight on Tashkent's calendar (UTC+5, no DST).
  const startOfDay = new Date(`${todayInTashkent()}T00:00:00+05:00`);

  let leadsQuery = admin
    .from("cc_leads")
    .select("*")
    .eq("organization_id", org.id)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (statusFilter && statusFilter in STATUS_LABELS) {
    leadsQuery = leadsQuery.eq("status", statusFilter as CcLeadStatus);
  }

  const [{ data: leads }, { data: allStatuses }, { data: todayCalls }, { data: recentCalls }] = await Promise.all([
    leadsQuery,
    admin.from("cc_leads").select("status").eq("organization_id", org.id).limit(10000),
    admin
      .from("cc_calls")
      .select("status, duration_secs, direction")
      .eq("organization_id", org.id)
      .eq("is_test", false)
      .gte("created_at", startOfDay.toISOString()),
    admin
      .from("cc_calls")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const counts = new Map<string, number>();
  for (const l of allStatuses ?? []) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
  const totalLeads = allStatuses?.length ?? 0;
  const won = counts.get("won") ?? 0;
  const callsToday = todayCalls?.length ?? 0;
  const connectedToday = (todayCalls ?? []).filter((c) => c.status === "done").length;
  const minutesToday = Math.round(
    (todayCalls ?? []).reduce((sum, c) => sum + (c.duration_secs ?? 0), 0) / 60,
  );

  const leadById = new Map((leads ?? []).map((l) => [l.id, l]));
  const inWindow = isWithinCallWindow(org);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://izdosh.uz";

  return (
    <div>
      <h1 className="text-2xl font-bold text-white">AI Call Center</h1>
      <p className="mt-1 text-sm text-slate-500">
        AI agent yangi lidlarga qo&apos;ng&apos;iroq qiladi, saralaydi, to&apos;lov havolasini yuboradi va
        issiq lidni operatorga o&apos;tkazadi. Kiruvchi qo&apos;ng&apos;iroqlarga ham javob beradi.
      </p>

      {msg && (
        <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
          {msg}
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Holat", org.is_enabled ? (inWindow ? "Ishlayapti" : "Ish vaqti emas") : "O'chirilgan"],
          ["Lidlar", String(totalLeads)],
          ["Bugun qo'ng'iroq", `${callsToday} (${connectedToday} gaplashdi)`],
          ["Bugun daqiqa", String(minutesToday)],
          ["Sotildi", totalLeads ? `${won} (${Math.round((won / totalLeads) * 100)}%)` : "0"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-slate-800 p-3">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="mt-1 text-lg font-semibold text-white">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <a href="?">
          <Badge variant={!statusFilter ? "default" : "outline"}>Hammasi</Badge>
        </a>
        {(Object.keys(STATUS_LABELS) as CcLeadStatus[]).map((s) => (
          <a key={s} href={`?status=${s}`}>
            <Badge variant={statusFilter === s ? "default" : "outline"}>
              {STATUS_LABELS[s]} · {counts.get(s) ?? 0}
            </Badge>
          </a>
        ))}
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-white">Sinov qo&apos;ng&apos;irog&apos;i</h2>
        <p className="mt-1 text-sm text-slate-500">
          Dilnoza bilan mikrofon orqali xuddi telefondagidek gaplashib ko&apos;ring: qanday tushunadi, qanday javob beradi,
          e&apos;tirozlarga nima deydi.
        </p>
        <div className="mt-3">
          <CallCenterSimulator />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-white">Lid qo&apos;shish</h2>
        <form action={addCcLead} className="mt-3 flex flex-wrap items-end gap-3 rounded-lg border border-slate-800 p-4">
          <div className="w-44">
            <label className="block text-xs text-slate-500">Ism</label>
            <input name="full_name" className={inputCls} />
          </div>
          <div className="w-48">
            <label className="block text-xs text-slate-500">Telefon</label>
            <input name="phone" required placeholder="+998 90 123 45 67" className={inputCls} />
          </div>
          <div className="w-48">
            <label className="block text-xs text-slate-500">Qiziqqan kurs</label>
            <input name="course_interest" placeholder="Uzum Market" className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" name="consent" required /> Mijoz qo&apos;ng&apos;iroqqa rozi
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <input type="checkbox" name="queue_now" /> Darhol navbatga
          </label>
          <Button type="submit">Qo&apos;shish</Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-2">
          <form action={importInstallmentLeads}>
            <Button type="submit" variant="outline" size="sm">
              Muddatli to&apos;lov so&apos;rovlarini import qilish
            </Button>
          </form>
          <form action={runDispatchNow}>
            <Button type="submit" variant="outline" size="sm">
              Navbatdagilarga hozir qo&apos;ng&apos;iroq qilish
            </Button>
          </form>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-white">Lidlar</h2>
        <ScrollFadeX>
          <table className="mt-3 w-full min-w-[900px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-left text-slate-400">
                <th className="py-2 pr-4">Mijoz</th>
                <th className="py-2 pr-4">Kurs</th>
                <th className="py-2 pr-4">Holat</th>
                <th className="py-2 pr-4">AI xulosasi</th>
                <th className="py-2 pr-4">Urinish</th>
                <th className="py-2 pr-4">Amallar</th>
              </tr>
            </thead>
            <tbody>
              {(leads ?? []).map((l) => (
                <tr key={l.id} className="border-b border-slate-900 align-top">
                  <td className="py-3 pr-4">
                    <div className="text-white">{l.full_name ?? "—"}</div>
                    <div className="text-xs text-slate-500">{formatCcPhone(l.phone)}</div>
                    <div className="text-xs text-slate-600">{l.source}</div>
                  </td>
                  <td className="py-3 pr-4 text-slate-300">{l.course_interest ?? "—"}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={l.status === "won" ? "default" : "secondary"}>{STATUS_LABELS[l.status]}</Badge>
                    {l.temperature && (
                      <div className="mt-1 text-xs text-slate-500">{TEMPERATURE_LABELS[l.temperature]}</div>
                    )}
                    {l.next_call_at && (
                      <div className="mt-1 text-xs text-slate-500">→ {formatDateTime(l.next_call_at)}</div>
                    )}
                  </td>
                  <td className="max-w-xs py-3 pr-4 text-xs text-slate-400">{l.summary ?? "—"}</td>
                  <td className="py-3 pr-4 text-slate-400">{l.attempts}</td>
                  <td className="py-3 pr-4">
                    <div className="flex flex-wrap gap-1">
                      {l.consent_at && !["do_not_call", "won", "calling"].includes(l.status) && (
                        <form action={callLeadNow.bind(null, l.id)}>
                          <Button type="submit" size="sm">Qo&apos;ng&apos;iroq qilish</Button>
                        </form>
                      )}
                      {l.status !== "won" && (
                        <form action={setCcLeadStatus.bind(null, l.id, "won")}>
                          <Button type="submit" size="sm" variant="outline">Sotildi</Button>
                        </form>
                      )}
                      {l.status !== "do_not_call" && (
                        <form action={setCcLeadStatus.bind(null, l.id, "do_not_call")}>
                          <Button type="submit" size="sm" variant="ghost">Qo&apos;ng&apos;iroq qilmang</Button>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {!leads?.length && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Hozircha lidlar yo&apos;q
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollFadeX>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-white">So&apos;nggi qo&apos;ng&apos;iroqlar</h2>
        <div className="mt-3 space-y-2">
          {(recentCalls ?? []).map((c) => {
            const lead = c.lead_id ? leadById.get(c.lead_id) : undefined;
            return (
              <details key={c.id} className="rounded-lg border border-slate-800 p-3">
                <summary className="cursor-pointer text-sm text-slate-300">
                  {c.is_test ? "SINOV · " : ""}
                  {formatDateTime(c.created_at)} · {c.direction === "inbound" ? "kiruvchi" : "chiquvchi"} ·{" "}
                  {lead ? (lead.full_name ?? formatCcPhone(lead.phone)) : "—"} · {c.status}
                  {c.duration_secs ? ` · ${Math.round(c.duration_secs / 60)} daq.` : ""}
                  {c.outcome ? ` · ${c.outcome}` : ""}
                </summary>
                {c.summary && <p className="mt-2 text-xs text-slate-400">{c.summary}</p>}
                {c.error && <p className="mt-2 text-xs text-red-400">{c.error}</p>}
                {Array.isArray(c.transcript) && (
                  <div className="mt-2 space-y-1 text-xs">
                    {(c.transcript as { role?: string; message?: string | null }[])
                      .filter((t) => t.message)
                      .map((t, i) => (
                        <p key={i} className={t.role === "agent" ? "text-amber-300" : "text-slate-300"}>
                          <b>{t.role === "agent" ? "AI" : "Mijoz"}:</b> {t.message}
                        </p>
                      ))}
                  </div>
                )}
              </details>
            );
          })}
          {!recentCalls?.length && <p className="text-sm text-slate-500">Hozircha qo&apos;ng&apos;iroqlar yo&apos;q.</p>}
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-white">Sozlamalar</h2>
        <form action={saveCcSettings} className="mt-3 grid gap-4 rounded-lg border border-slate-800 p-4 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" name="is_enabled" defaultChecked={org.is_enabled} /> Call center yoqilgan
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" name="auto_call_new_leads" defaultChecked={org.auto_call_new_leads} /> Yangi lidga
            avtomatik qo&apos;ng&apos;iroq
          </label>
          <div>
            <label className="block text-xs text-slate-500">Ish vaqti boshlanishi (soat, 9 dan erta emas)</label>
            <input name="call_window_start" type="number" min={9} max={17} defaultValue={org.call_window_start} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Ish vaqti tugashi (soat, 18 dan kech emas)</label>
            <input name="call_window_end" type="number" min={10} max={18} defaultValue={org.call_window_end} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Bir vaqtda nechta qo&apos;ng&apos;iroq</label>
            <input name="max_concurrent_calls" type="number" min={1} max={100} defaultValue={org.max_concurrent_calls} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Bitta lidga maksimal urinish</label>
            <input name="max_attempts" type="number" min={1} max={10} defaultValue={org.max_attempts} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Qayta urinish oralig&apos;i (daqiqa)</label>
            <input name="retry_after_minutes" type="number" min={10} max={1440} defaultValue={org.retry_after_minutes} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">Telefoniya</label>
            <select name="telephony_provider" defaultValue={org.telephony_provider} className={inputCls}>
              <option value="sip_trunk">SIP trunk (UTeL, onlinePBX, Sipuni…)</option>
              <option value="twilio">Twilio</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500">ElevenLabs agent ID</label>
            <input name="elevenlabs_agent_id" defaultValue={org.elevenlabs_agent_id ?? ""} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-slate-500">ElevenLabs telefon raqam ID</label>
            <input name="elevenlabs_phone_number_id" defaultValue={org.elevenlabs_phone_number_id ?? ""} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit">Saqlash</Button>
          </div>
        </form>

        <div className="mt-4 rounded-lg border border-slate-800 p-4 text-sm text-slate-400">
          <p className="font-medium text-slate-300">Reklama formalaridan lid qabul qilish</p>
          <p className="mt-1 text-xs">
            POST <code className="text-amber-400">{siteUrl}/api/call-center/leads?org={org.slug}</code>, sarlavha{" "}
            <code className="text-amber-400">x-cc-key</code>, tana:{" "}
            <code>{`{"phone":"+998901234567","full_name":"...","course_interest":"...","source":"instagram","consent":true}`}</code>
          </p>
          <p className="mt-2 text-xs">
            Kalit: <code className="break-all text-slate-300">{org.intake_key ?? "—"}</code>
          </p>
          <form action={rotateIntakeKey} className="mt-2">
            <Button type="submit" size="sm" variant="outline">Yangi kalit</Button>
          </form>
        </div>
      </section>
    </div>
  );
}
