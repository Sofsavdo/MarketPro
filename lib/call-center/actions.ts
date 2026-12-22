"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { getDefaultOrg } from "./org";
import { placeCall, dispatchDueCalls } from "./dispatcher";
import { toCcPhone } from "./phone";
import { LEGAL_WINDOW_END, LEGAL_WINDOW_START } from "./window";
import type { CcLeadStatus } from "@/lib/supabase/types";

const PAGE = "/admin/call-center";

function back(msg: string): never {
  revalidatePath(PAGE);
  redirect(`${PAGE}?msg=${encodeURIComponent(msg)}`);
}

function intField(formData: FormData, key: string, min: number, max: number, fallback: number) {
  const n = Number(formData.get(key));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export async function saveCcSettings(formData: FormData) {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi — schema.sql'ni ishga tushiring");

  // Never wider than the legal 09:00–18:00 window for advertising calls.
  const start = intField(formData, "call_window_start", LEGAL_WINDOW_START, LEGAL_WINDOW_END - 1, LEGAL_WINDOW_START);
  const end = intField(formData, "call_window_end", start + 1, LEGAL_WINDOW_END, LEGAL_WINDOW_END);
  const provider = formData.get("telephony_provider") === "twilio" ? "twilio" : "sip_trunk";

  const admin = await createAdminClient();
  await admin
    .from("cc_organizations")
    .update({
      is_enabled: formData.get("is_enabled") === "on",
      auto_call_new_leads: formData.get("auto_call_new_leads") === "on",
      call_window_start: start,
      call_window_end: end,
      max_concurrent_calls: intField(formData, "max_concurrent_calls", 1, 100, 5),
      max_attempts: intField(formData, "max_attempts", 1, 10, 3),
      retry_after_minutes: intField(formData, "retry_after_minutes", 10, 24 * 60, 120),
      elevenlabs_agent_id: String(formData.get("elevenlabs_agent_id") ?? "").trim() || null,
      elevenlabs_phone_number_id: String(formData.get("elevenlabs_phone_number_id") ?? "").trim() || null,
      telephony_provider: provider,
    })
    .eq("id", org.id);

  back("Sozlamalar saqlandi");
}

export async function addCcLead(formData: FormData) {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi");

  const phone = toCcPhone(String(formData.get("phone") ?? ""));
  if (!phone) back("Telefon raqam noto'g'ri: +998 XX XXX XX XX");
  if (formData.get("consent") !== "on") {
    back("Mijoz qo'ng'iroqqa rozilik berganini belgilang — rozilisiz qo'ng'iroq qilinmaydi");
  }

  const nowIso = new Date().toISOString();
  const queue = formData.get("queue_now") === "on";
  const admin = await createAdminClient();
  const { error } = await admin.from("cc_leads").insert({
    organization_id: org.id,
    phone,
    full_name: String(formData.get("full_name") ?? "").trim() || null,
    course_interest: String(formData.get("course_interest") ?? "").trim() || null,
    source: "manual",
    consent_at: nowIso,
    consent_source: "admin_confirmed",
    status: queue ? "queued" : "new",
    next_call_at: queue ? nowIso : null,
  });
  if (error) back(error.code === "23505" ? "Bu raqam ro'yxatda allaqachon bor" : "Lidni saqlab bo'lmadi");
  back(queue ? "Lid qo'shildi va navbatga qo'yildi" : "Lid qo'shildi");
}

/** "Qo'ng'iroq qilish" — dial this lead right now. */
export async function callLeadNow(leadId: string) {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi");
  const admin = await createAdminClient();
  const { data: lead } = await admin
    .from("cc_leads")
    .select("*")
    .eq("id", leadId)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!lead) back("Lid topilmadi");

  const result = await placeCall(org, lead);
  back(result.ok ? "Qo'ng'iroq boshlandi" : `Qo'ng'iroq qilinmadi: ${result.error}`);
}

const MANUAL_STATUSES: CcLeadStatus[] = [
  "new",
  "queued",
  "handed_to_operator",
  "won",
  "lost",
  "do_not_call",
];

export async function setCcLeadStatus(leadId: string, status: CcLeadStatus) {
  await requireAdmin();
  if (!MANUAL_STATUSES.includes(status)) back("Bu holatni qo'lda qo'yib bo'lmaydi");
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi");
  const admin = await createAdminClient();
  const nowIso = new Date().toISOString();
  await admin
    .from("cc_leads")
    .update({
      status,
      next_call_at: status === "queued" ? nowIso : null,
      ...(status === "queued" ? { attempts: 0 } : {}),
      updated_at: nowIso,
    })
    .eq("id", leadId)
    .eq("organization_id", org.id);
  back("Holat yangilandi");
}

/**
 * Brings in installment requests from the site (installment_leads): those
 * people asked for an operator to call them, so that request is recorded as
 * their consent. Waitlist sign-ups are NOT imported — they only asked to be
 * told when a course opens, not to be phoned.
 */
export async function importInstallmentLeads() {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi");
  const admin = await createAdminClient();

  const { data: rows } = await admin
    .from("installment_leads")
    .select("id, user_id, guest_name, guest_phone, course_id, status, created_at")
    .in("status", ["new", "contacted"])
    .order("created_at", { ascending: false })
    .limit(500);

  const userIds = [...new Set((rows ?? []).map((r) => r.user_id).filter((v): v is string => Boolean(v)))];
  const courseIds = [...new Set((rows ?? []).map((r) => r.course_id))];
  const [{ data: profiles }, { data: courses }] = await Promise.all([
    userIds.length
      ? admin.from("profiles").select("id, full_name, phone").in("id", userIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null; phone: string | null }[] }),
    courseIds.length
      ? admin.from("courses").select("id, title_uz").in("id", courseIds)
      : Promise.resolve({ data: [] as { id: string; title_uz: string }[] }),
  ]);
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));
  const courseById = new Map((courses ?? []).map((c) => [c.id, c.title_uz]));

  let added = 0;
  for (const r of rows ?? []) {
    const profile = r.user_id ? profileById.get(r.user_id) : undefined;
    const phone = toCcPhone(profile?.phone ?? r.guest_phone);
    if (!phone) continue;
    const { data: inserted } = await admin
      .from("cc_leads")
      .upsert(
        {
          organization_id: org.id,
          phone,
          full_name: profile?.full_name ?? r.guest_name ?? null,
          course_interest: courseById.get(r.course_id) ?? null,
          source: "installment_request",
          consent_at: r.created_at,
          consent_source: "installment_request",
          profile_id: r.user_id,
        },
        { onConflict: "organization_id,phone", ignoreDuplicates: true },
      )
      .select("id");
    added += inserted?.length ?? 0;
  }
  back(`${added} ta yangi lid qo'shildi`);
}

export async function runDispatchNow() {
  await requireAdmin();
  const r = await dispatchDueCalls();
  back(
    r.skipped.length
      ? `Qo'ng'iroq qilinmadi: ${r.skipped.join("; ")}`
      : `${r.placed} ta qo'ng'iroq boshlandi${r.failed ? `, ${r.failed} tasi xato` : ""}`,
  );
}

export async function rotateIntakeKey() {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) back("Tashkilot topilmadi");
  const admin = await createAdminClient();
  await admin
    .from("cc_organizations")
    .update({ intake_key: crypto.randomBytes(24).toString("hex") })
    .eq("id", org.id);
  back("Yangi kalit yaratildi — eski kalit endi ishlamaydi");
}

/**
 * Simulator: a short-lived signed URL for a browser voice session with the
 * organization's real agent (same prompt, voice, tools and analysis as a
 * phone call). Returned to the admin's own browser only; the API key never
 * leaves the server.
 */
export async function getSimulatorSession(): Promise<{ ok: true; signedUrl: string } | { ok: false; error: string }> {
  await requireAdmin();
  const org = await getDefaultOrg();
  if (!org) return { ok: false, error: "Tashkilot topilmadi — schema.sql'ni ishga tushiring" };
  if (!org.elevenlabs_agent_id) return { ok: false, error: "Sozlamalarda ElevenLabs agent ID kiritilmagan" };
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return { ok: false, error: "ELEVENLABS_API_KEY sozlanmagan" };

  const url = new URL("https://api.elevenlabs.io/v1/convai/conversation/get-signed-url");
  url.searchParams.set("agent_id", org.elevenlabs_agent_id);
  try {
    const res = await fetch(url, { headers: { "xi-api-key": apiKey }, signal: AbortSignal.timeout(10_000) });
    const body = (await res.json().catch(() => null)) as { signed_url?: string } | null;
    if (!res.ok || !body?.signed_url) return { ok: false, error: `ElevenLabs javob bermadi (HTTP ${res.status})` };
    return { ok: true, signedUrl: body.signed_url };
  } catch {
    return { ok: false, error: "ElevenLabs bilan bog'lanib bo'lmadi" };
  }
}
