import { createAdminClient } from "@/lib/supabase/server";
import { sendTelegramMessage } from "@/lib/telegram/client";
import { formatCcPhone, toCcPhone } from "./phone";
import { requeueOrGiveUp } from "./dispatcher";
import { getDefaultOrg, type CcLead, type CcOrganization } from "./org";
import type { CcLeadStatus, CcTemperature } from "@/lib/supabase/types";

/**
 * The agent's "Data collection" fields (configured on the ElevenLabs agent,
 * see docs in the admin page). `outcome` drives what happens to the lead.
 */
export const CALL_OUTCOMES = [
  "hot",
  "warm",
  "callback",
  "not_interested",
  "do_not_call",
  "wrong_number",
  "no_conversation",
] as const;
type CallOutcome = (typeof CALL_OUTCOMES)[number];

type DataCollection = Record<string, { value?: unknown } | undefined>;

export interface ConversationData {
  agent_id?: string;
  conversation_id?: string;
  status?: string;
  transcript?: unknown[];
  metadata?: {
    call_duration_secs?: number;
    phone_call?: { external_number?: string; direction?: string } | null;
  };
  analysis?: {
    data_collection_results?: DataCollection;
    transcript_summary?: string;
    call_successful?: string;
  };
  conversation_initiation_client_data?: {
    dynamic_variables?: Record<string, unknown>;
  };
}

function readValue(dc: DataCollection | undefined, key: string): unknown {
  return dc?.[key]?.value;
}

function asOutcome(v: unknown): CallOutcome {
  return typeof v === "string" && (CALL_OUTCOMES as readonly string[]).includes(v)
    ? (v as CallOutcome)
    : "no_conversation";
}

/** Statuses a call result must never overwrite. */
const STICKY: CcLeadStatus[] = ["won", "do_not_call"];

function nextStateFor(
  outcome: CallOutcome,
  wantsOperator: boolean,
  callbackAt: string | null,
  current: CcLeadStatus,
): { status: CcLeadStatus; temperature: CcTemperature | null; next_call_at: string | null } | "retry" {
  switch (outcome) {
    case "hot":
      // The agent may already have sent a checkout link during the call.
      if (current === "payment_link_sent" && !wantsOperator) {
        return { status: "payment_link_sent", temperature: "hot", next_call_at: null };
      }
      return { status: wantsOperator ? "handed_to_operator" : "qualified", temperature: "hot", next_call_at: null };
    case "warm":
    case "callback": {
      const at = callbackAt ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      return { status: "callback", temperature: outcome === "warm" ? "warm" : null, next_call_at: at };
    }
    case "not_interested":
      return { status: "lost", temperature: "cold", next_call_at: null };
    case "do_not_call":
      return { status: "do_not_call", temperature: "cold", next_call_at: null };
    case "wrong_number":
      return { status: "lost", temperature: null, next_call_at: null };
    default:
      return "retry";
  }
}

function parseCallbackAt(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime()) || d.getTime() < Date.now()) return null;
  return d.toISOString();
}

/**
 * Applies a finished conversation (post_call_transcription webhook) to the
 * call row and its lead. An inbound call from an unknown number creates a
 * lead — the caller rang us, so consent to be called back is recorded as
 * `inbound_call`.
 */
export async function applyConversationResult(data: ConversationData) {
  const admin = await createAdminClient();
  const conversationId = data.conversation_id;
  if (!conversationId) return { ok: false as const, reason: "no_conversation_id" };

  const vars = data.conversation_initiation_client_data?.dynamic_variables ?? {};
  const dc = data.analysis?.data_collection_results;
  const outcome = asOutcome(readValue(dc, "outcome"));
  const wantsOperator = readValue(dc, "wants_operator") === true;
  const course = readValue(dc, "course_interest");
  const callbackAt = parseCallbackAt(readValue(dc, "callback_at"));
  const summary = data.analysis?.transcript_summary ?? null;

  const { data: existingCall } = await admin
    .from("cc_calls")
    .select("*")
    .eq("conversation_id", conversationId)
    .maybeSingle();

  // A simulator session from the admin panel: keep the call and the AI's
  // analysis for review, but never create or move a lead or notify anyone.
  if (vars.is_test === "1" || vars.is_test === 1 || vars.is_test === true) {
    const { data: testOrg } = data.agent_id
      ? await admin.from("cc_organizations").select("id").eq("elevenlabs_agent_id", data.agent_id).maybeSingle()
      : { data: null };
    if (!testOrg) return { ok: false as const, reason: "unknown_organization" };
    const testFields = {
      status: "done" as const,
      is_test: true,
      duration_secs: data.metadata?.call_duration_secs ?? null,
      outcome,
      summary,
      transcript: data.transcript ?? null,
      data_collection: dc ?? null,
      ended_at: new Date().toISOString(),
    };
    if (existingCall) await admin.from("cc_calls").update(testFields).eq("id", existingCall.id);
    else
      await admin.from("cc_calls").insert({
        organization_id: testOrg.id,
        direction: "inbound",
        conversation_id: conversationId,
        ...testFields,
      });
    return { ok: true as const };
  }

  // Resolve organization + lead.
  let org: CcOrganization | null = null;
  let lead: CcLead | null = null;

  const leadId = typeof vars.lead_id === "string" && vars.lead_id ? vars.lead_id : existingCall?.lead_id ?? null;
  if (leadId) {
    const { data: l } = await admin.from("cc_leads").select("*").eq("id", leadId).maybeSingle();
    lead = l;
  }
  const orgId = lead?.organization_id ?? existingCall?.organization_id ?? null;
  if (orgId) {
    const { data: o } = await admin.from("cc_organizations").select("*").eq("id", orgId).maybeSingle();
    org = o;
  } else if (data.agent_id) {
    const { data: o } = await admin
      .from("cc_organizations")
      .select("*")
      .eq("elevenlabs_agent_id", data.agent_id)
      .maybeSingle();
    org = o;
  }
  if (!org) return { ok: false as const, reason: "unknown_organization" };

  const isInbound = !existingCall && !leadId;
  if (isInbound) {
    const callerRaw =
      (typeof vars.system__caller_id === "string" ? vars.system__caller_id : null) ??
      data.metadata?.phone_call?.external_number ??
      null;
    const phone = toCcPhone(callerRaw);
    if (phone) {
      const nowIso = new Date().toISOString();
      const { data: upserted } = await admin
        .from("cc_leads")
        .upsert(
          {
            organization_id: org.id,
            phone,
            source: "inbound_call",
            consent_at: nowIso,
            consent_source: "inbound_call",
            status: "new",
          },
          { onConflict: "organization_id,phone", ignoreDuplicates: true },
        )
        .select("*")
        .maybeSingle();
      lead = upserted;
      if (!lead) {
        const { data: l } = await admin
          .from("cc_leads")
          .select("*")
          .eq("organization_id", org.id)
          .eq("phone", phone)
          .maybeSingle();
        lead = l;
      }
    }
  }

  const callFields = {
    status: "done" as const,
    duration_secs: data.metadata?.call_duration_secs ?? null,
    outcome,
    summary,
    transcript: data.transcript ?? null,
    data_collection: dc ?? null,
    ended_at: new Date().toISOString(),
  };
  if (existingCall) {
    await admin.from("cc_calls").update(callFields).eq("id", existingCall.id);
  } else {
    await admin.from("cc_calls").insert({
      organization_id: org.id,
      lead_id: lead?.id ?? null,
      direction: isInbound ? "inbound" : "outbound",
      conversation_id: conversationId,
      ...callFields,
    });
  }

  if (!lead || STICKY.includes(lead.status)) return { ok: true as const };

  const next = nextStateFor(outcome, wantsOperator, callbackAt, lead.status);
  if (next === "retry") {
    if (lead.status === "calling") await requeueOrGiveUp(org, lead);
    return { ok: true as const };
  }

  await admin
    .from("cc_leads")
    .update({
      ...next,
      summary: summary ?? lead.summary,
      course_interest: typeof course === "string" && course ? course : lead.course_interest,
      updated_at: new Date().toISOString(),
    })
    .eq("id", lead.id);

  if (next.status === "handed_to_operator" || next.status === "qualified") {
    void notifyOperators(
      `🔥 Issiq lid: ${lead.full_name ?? "—"} ${formatCcPhone(lead.phone)}\n` +
        `Kurs: ${typeof course === "string" && course ? course : lead.course_interest ?? "—"}\n` +
        (wantsOperator ? "Operator bilan gaplashmoqchi.\n" : "") +
        (summary ? `AI xulosasi: ${summary.slice(0, 500)}` : ""),
    );
  }

  return { ok: true as const };
}

/**
 * Best-effort ping to the Telegram chat already linked to the admin bot
 * (ai_telegram_settings, see the AI Department), so a hot lead reaches a
 * human within seconds. Silently skipped if the bot isn't configured.
 */
async function notifyOperators(text: string) {
  try {
    const admin = await createAdminClient();
    const { data: rows } = await admin.from("ai_telegram_settings").select("chat_id").limit(5);
    await Promise.all((rows ?? []).map((r) => sendTelegramMessage(r.chat_id, text)));
  } catch (err) {
    console.error("call-center telegram notify failed:", err);
  }
}

/** call_initiation_failure webhook: the phone rang out, was busy, or failed. */
export async function applyCallInitiationFailure(data: { conversation_id?: string; failure_reason?: string }) {
  if (!data.conversation_id) return;
  const admin = await createAdminClient();
  const { data: call } = await admin
    .from("cc_calls")
    .select("*")
    .eq("conversation_id", data.conversation_id)
    .maybeSingle();
  if (!call) return;

  await admin
    .from("cc_calls")
    .update({
      status: "no_answer",
      error: data.failure_reason ?? null,
      ended_at: new Date().toISOString(),
    })
    .eq("id", call.id);

  if (!call.lead_id) return;
  const [{ data: lead }, { data: org }] = await Promise.all([
    admin.from("cc_leads").select("*").eq("id", call.lead_id).maybeSingle(),
    admin.from("cc_organizations").select("*").eq("id", call.organization_id).maybeSingle(),
  ]);
  if (lead && org && lead.status === "calling") await requeueOrGiveUp(org, lead);
}

/**
 * Called once a payment reaches `paid` (lib/payments/grant-access.ts): any
 * call-center lead with the buyer's phone number is marked won, which is
 * what the admin panel's conversion numbers count.
 */
export async function markLeadsWonForUser(userId: string) {
  const admin = await createAdminClient();
  const { data: profile } = await admin.from("profiles").select("phone").eq("id", userId).maybeSingle();
  const phone = toCcPhone(profile?.phone);
  if (!phone) return;
  // Only this deployment's own organization — a payment on izdosh.uz must
  // never mark another (B2B) company's lead with the same number as won.
  const org = await getDefaultOrg();
  if (!org) return;
  await admin
    .from("cc_leads")
    .update({ status: "won", profile_id: userId, next_call_at: null, updated_at: new Date().toISOString() })
    .eq("organization_id", org.id)
    .eq("phone", phone)
    .neq("status", "won");
}
