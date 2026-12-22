import { createAdminClient } from "@/lib/supabase/server";
import { startOutboundCall } from "./elevenlabs";
import { isWithinCallWindow } from "./window";
import { toE164 } from "./phone";
import type { CcLead, CcOrganization } from "./org";

/** A call still `initiated` after this long is assumed finished/lost. */
const ACTIVE_CALL_WINDOW_MS = 20 * 60 * 1000;

export type PlaceCallResult = { ok: true } | { ok: false; error: string };

function canDial(org: CcOrganization): string | null {
  if (!org.is_enabled) return "Call center o'chirilgan";
  if (!org.elevenlabs_agent_id) return "ElevenLabs agent ID kiritilmagan";
  if (!org.elevenlabs_phone_number_id) return "Telefon raqam ID kiritilmagan";
  if (!isWithinCallWindow(org)) {
    return `Qo'ng'iroq vaqti ${org.call_window_start}:00–${org.call_window_end}:00 oralig'ida`;
  }
  return null;
}

/**
 * Dials one lead now. The lead is claimed with a conditional update on its
 * current status first, so two dispatcher ticks (or a tick and an admin's
 * "Qo'ng'iroq qilish" press) can never ring the same person twice.
 */
export async function placeCall(org: CcOrganization, lead: CcLead): Promise<PlaceCallResult> {
  const blocked = canDial(org);
  if (blocked) return { ok: false, error: blocked };
  if (!lead.consent_at) return { ok: false, error: "Lid qo'ng'iroqqa rozilik bermagan" };
  if (lead.status === "do_not_call") return { ok: false, error: "Lid qo'ng'iroq qilmaslikni so'ragan" };

  const admin = await createAdminClient();
  const nowIso = new Date().toISOString();
  const { data: claimed } = await admin
    .from("cc_leads")
    .update({ status: "calling", attempts: lead.attempts + 1, last_call_at: nowIso, updated_at: nowIso })
    .eq("id", lead.id)
    .eq("status", lead.status)
    .select("id")
    .maybeSingle();
  if (!claimed) return { ok: false, error: "Lid allaqachon boshqa qo'ng'iroqda" };

  const result = await startOutboundCall({
    provider: org.telephony_provider,
    agentId: org.elevenlabs_agent_id!,
    phoneNumberId: org.elevenlabs_phone_number_id!,
    toNumber: toE164(lead.phone),
    dynamicVariables: {
      lead_id: lead.id,
      lead_name: lead.full_name ?? "",
      // Agent's first message is "Assalomu alaykum{{lead_name_greeting}}! …"
      lead_name_greeting: lead.full_name ? `, ${lead.full_name.split(" ")[0]}` : "",
      opening_line: lead.course_interest
        ? `Siz "${lead.course_interest}" kursiga qiziqish bildirgan ekansiz, bir-ikki daqiqa gaplashsak bo'ladimi?`
        : "Siz kurslarimizga qiziqish bildirgan ekansiz, bir-ikki daqiqa gaplashsak bo'ladimi?",
      course_interest: lead.course_interest ?? "",
      organization_name: org.name,
    },
  });

  if (!result.ok) {
    await admin.from("cc_calls").insert({
      organization_id: org.id,
      lead_id: lead.id,
      direction: "outbound",
      status: "failed",
      error: result.error,
      ended_at: nowIso,
    });
    await requeueOrGiveUp(org, { ...lead, attempts: lead.attempts + 1 });
    return { ok: false, error: result.error };
  }

  await admin.from("cc_calls").insert({
    organization_id: org.id,
    lead_id: lead.id,
    direction: "outbound",
    status: "initiated",
    conversation_id: result.conversationId,
  });
  return { ok: true };
}

/** After a missed / failed attempt: try again later, or stop after max_attempts. */
export async function requeueOrGiveUp(org: CcOrganization, lead: Pick<CcLead, "id" | "attempts">) {
  const admin = await createAdminClient();
  const giveUp = lead.attempts >= org.max_attempts;
  await admin
    .from("cc_leads")
    .update({
      status: giveUp ? "unreachable" : "queued",
      next_call_at: giveUp ? null : new Date(Date.now() + org.retry_after_minutes * 60_000).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", lead.id)
    .eq("status", "calling");
}

/**
 * One dispatcher tick: for every enabled organization inside its call
 * window, fills free concurrency slots with the leads that are due (queued
 * or a requested callback whose time has come), oldest first.
 */
export async function dispatchDueCalls(): Promise<{ placed: number; failed: number; skipped: string[] }> {
  const admin = await createAdminClient();
  const { data: orgs } = await admin.from("cc_organizations").select("*").eq("is_enabled", true);

  let placed = 0;
  let failed = 0;
  const skipped: string[] = [];

  for (const org of orgs ?? []) {
    const blocked = canDial(org);
    if (blocked) {
      skipped.push(`${org.slug}: ${blocked}`);
      continue;
    }

    const { count: active } = await admin
      .from("cc_calls")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org.id)
      .eq("status", "initiated")
      .gte("created_at", new Date(Date.now() - ACTIVE_CALL_WINDOW_MS).toISOString());

    const slots = org.max_concurrent_calls - (active ?? 0);
    if (slots <= 0) continue;

    const { data: due } = await admin
      .from("cc_leads")
      .select("*")
      .eq("organization_id", org.id)
      .in("status", ["queued", "callback"])
      .not("consent_at", "is", null)
      .lte("next_call_at", new Date().toISOString())
      .order("next_call_at", { ascending: true })
      .limit(slots);

    const results = await Promise.all((due ?? []).map((lead) => placeCall(org, lead)));
    for (const r of results) {
      if (r.ok) placed += 1;
      else failed += 1;
    }
  }

  return { placed, failed, skipped };
}
