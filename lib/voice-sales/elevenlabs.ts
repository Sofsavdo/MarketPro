const API_ROOT = "https://api.elevenlabs.io/v1";
export const DEFAULT_VOICE_AGENT_ID = "agent_6501mae55xw6e9t9qgfvjnxgbvc9";

export type ElevenLabsStatus = {
  configured: boolean;
  agentId: string;
  agentName?: string;
  agentReady: boolean;
  phoneNumberId?: string;
  phoneNumber?: string;
  phoneReady: boolean;
  inboundReady: boolean;
  error?: string;
};

async function elevenLabs(path: string, init?: RequestInit) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY sozlanmagan");
  if (!key.startsWith("sk_")) {
    throw new Error("ELEVENLABS_API_KEY noto‘g‘ri: Railway’ga API key ID emas, ElevenLabs’da yaratilgan sk_ bilan boshlanuvchi API key kiriting.");
  }
  const response = await fetch(`${API_ROOT}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "xi-api-key": key,
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const rawBody = await response.text();
  let body: any = {};
  if (rawBody) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      if (response.ok) throw new Error(`ElevenLabs HTTP ${response.status}: JSON bo‘lmagan javob qaytdi.`);
    }
  } else if (response.ok && response.status !== 204) {
    throw new Error(`ElevenLabs HTTP ${response.status}: javob bo‘sh.`);
  }
  if (!response.ok) {
    const detail = body?.detail?.message ?? body?.detail ?? body?.message;
    throw new Error(typeof detail === "string" ? detail : `ElevenLabs HTTP ${response.status}${rawBody.startsWith("<!DOCTYPE") ? " (JSON emas javob qaytdi)" : ""}`);
  }
  return body;
}
export async function getElevenLabsStatus(): Promise<ElevenLabsStatus> {
  const agentId = process.env.ELEVENLABS_AGENT_ID || DEFAULT_VOICE_AGENT_ID;
  if (!process.env.ELEVENLABS_API_KEY) {
    return { configured: false, agentId, agentReady: false, phoneReady: false, inboundReady: false };
  }
  try {
    const [agent, phoneResponse, assignedResponse] = await Promise.all([
      elevenLabs(`/convai/agents/${agentId}`),
      elevenLabs("/convai/phone-numbers"),
      elevenLabs(`/convai/phone-numbers?agent_id=${encodeURIComponent(agentId)}`),
    ]);
    const numbers = Array.isArray(phoneResponse) ? phoneResponse : phoneResponse.phone_numbers ?? [];
    const assigned = Array.isArray(assignedResponse) ? assignedResponse : assignedResponse.phone_numbers ?? [];
    const requestedId = process.env.ELEVENLABS_PHONE_NUMBER_ID;
    const phone = requestedId
      ? numbers.find((item: any) => item.phone_number_id === requestedId)
      : assigned[0] ?? numbers[0];
    const inboundReady = Boolean(phone && assigned.some((item: any) => item.phone_number_id === phone.phone_number_id));
    return {
      configured: true,
      agentId,
      agentName: agent.name,
      agentReady: Boolean(agent.agent_id),
      phoneNumberId: phone?.phone_number_id,
      phoneNumber: phone?.phone_number,
      phoneReady: Boolean(phone),
      inboundReady,
    };
  } catch (error) {
    return {
      configured: true,
      agentId,
      agentReady: false,
      phoneReady: false,
      inboundReady: false,
      error: error instanceof Error ? error.message : "ElevenLabs ulanishida xato",
    };
  }
}

export async function listCampaigns() {
  const response = await elevenLabs("/convai/outbound-campaigns/campaigns?page_size=12");
  return Array.isArray(response) ? response : response.campaigns ?? [];
}

export async function updateCampaign(campaignId: string, action: "pause" | "resume" | "stop") {
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(campaignId)) throw new Error("Kampaniya identifikatori noto‘g‘ri.");
  return elevenLabs(`/convai/outbound-campaigns/campaigns/${campaignId}/${action}`, { method: "POST" });
}

export async function listCampaignCalls(campaignId: string) {
  const response = await elevenLabs(`/convai/outbound-campaigns/campaigns/${campaignId}/calls?page_size=20`);
  return Array.isArray(response) ? response : response.calls ?? [];
}

export async function getVoiceConversation(conversationId: string) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(conversationId)) throw new Error("Suhbat identifikatori noto‘g‘ri.");
  return elevenLabs(`/convai/conversations/${conversationId}`);
}

export async function createAgentTestSignedUrl() {
  const response = await elevenLabs(`/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(process.env.ELEVENLABS_AGENT_ID || DEFAULT_VOICE_AGENT_ID)}`);
  if (typeof response.signed_url !== "string") throw new Error("ElevenLabs signed URL qaytarmadi.");
  return response.signed_url as string;
}

export async function createOutboundCampaign(input: {
  name: string;
  phones: Array<{ phone: string; name: string; userId: string }>;
  agentId: string;
  phoneNumberId: string;
}) {
  return elevenLabs("/convai/outbound-campaigns/campaigns/submit", {
    method: "POST",
    body: JSON.stringify({
      call_name: input.name,
      agent_id: input.agentId,
      recipients: input.phones.map((person) => ({
        id: person.userId,
        phone_number: person.phone,
        conversation_initiation_client_data: {
          dynamic_variables: {
            first_name: person.name,
            lead_user_id: person.userId,
            campaign_name: input.name,
          },
        },
      })),
      channel_config: { agent_phone_number_id: input.phoneNumberId },
      target_concurrency_limit: 1,
      variant: "advanced",
      timezone: "Asia/Tashkent",
      policy: {
        timezone: "Asia/Tashkent",
        retry: {
          retry_delay_seconds: 1800,
          max_short_retries: 1,
          max_total_calls: 3,
          max_callbacks: 2,
          max_redirects: 0,
          interval_placement: "start",
          max_consecutive_failures_per_number: 1,
        },
        calling_periods: [{
          weekdays: [0, 1, 2, 3, 4, 5],
          intervals: [{ start: "10:00", end: "18:00" }],
        }],
        data_collection: {
          callback_time: "__system_data_collection_callback_time",
          redirect_phone_number: "__system_data_collection_redirect_phone_number",
          stop: "__system_data_collection_do_not_call",
        },
        followup_context: {
          call_type: true,
          previous_conversation_id: true,
          previous_summary: true,
          previous_transcript: true,
        },
      },
    }),
  });
}
