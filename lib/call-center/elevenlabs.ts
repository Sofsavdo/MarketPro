import crypto from "crypto";

const API_BASE = "https://api.elevenlabs.io";

export type OutboundCallResult =
  | { ok: true; conversationId: string | null }
  | { ok: false; error: string };

/**
 * Asks ElevenLabs to dial `toNumber` from the organization's imported phone
 * number with the given agent. `async: true` returns as soon as the call is
 * dispatched — busy / no-answer then arrive later as a
 * `call_initiation_failure` webhook (handled in app/api/call-center/webhook).
 * Dynamic variables reach the agent's prompt as {{lead_name}} etc.
 */
export async function startOutboundCall(params: {
  provider: "sip_trunk" | "twilio";
  agentId: string;
  phoneNumberId: string;
  toNumber: string;
  dynamicVariables: Record<string, string>;
}): Promise<OutboundCallResult> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return { ok: false, error: "ELEVENLABS_API_KEY sozlanmagan" };

  const path = params.provider === "twilio" ? "twilio" : "sip-trunk";
  try {
    const res = await fetch(`${API_BASE}/v1/convai/${path}/outbound-call`, {
      method: "POST",
      headers: { "content-type": "application/json", "xi-api-key": apiKey },
      body: JSON.stringify({
        agent_id: params.agentId,
        agent_phone_number_id: params.phoneNumberId,
        to_number: params.toNumber,
        async: true,
        conversation_initiation_client_data: { dynamic_variables: params.dynamicVariables },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await res.json().catch(() => null)) as
      | { success?: boolean; message?: string; conversation_id?: string | null; detail?: unknown }
      | null;
    if (!res.ok || !body?.success) {
      const detail = body?.message ?? (body?.detail ? JSON.stringify(body.detail) : `HTTP ${res.status}`);
      return { ok: false, error: detail.slice(0, 500) };
    }
    return { ok: true, conversationId: body.conversation_id ?? null };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "network_error" };
  }
}

/**
 * Verifies the `ElevenLabs-Signature: t=<unix>,v0=<hex>` header: HMAC-SHA256
 * of `${t}.${rawBody}` with the webhook's signing secret, rejected when the
 * timestamp is more than 30 minutes old (ElevenLabs' own SDK tolerance).
 */
export function verifyElevenLabsSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  toleranceSecs = 30 * 60,
): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    }),
  );
  const t = Number(parts.t);
  const v0 = parts.v0;
  if (!Number.isFinite(t) || !v0) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranceSecs) return false;

  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(v0, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface ElevenLabsConversation {
  agent_id?: string;
  status?: string;
  metadata?: { phone_call?: { external_number?: string } | null };
  conversation_initiation_client_data?: { dynamic_variables?: Record<string, unknown> };
}

/**
 * Looks a conversation up on ElevenLabs with our own API key. Agent tools
 * use this to authenticate a tool call: the caller only gets to name a
 * conversation id, and everything that matters (which agent, which phone,
 * which lead) is read from ElevenLabs itself, never from the request body.
 */
export async function getConversation(conversationId: string): Promise<ElevenLabsConversation | null> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey || !/^[A-Za-z0-9_-]{6,80}$/.test(conversationId)) return null;
  try {
    const res = await fetch(`${API_BASE}/v1/convai/conversations/${conversationId}`, {
      headers: { "xi-api-key": apiKey },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as ElevenLabsConversation;
  } catch {
    return null;
  }
}

/** Constant-time comparison for the shared secret agent tools send. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
