import { NextRequest, NextResponse } from "next/server";
import { verifyElevenLabsSignature } from "@/lib/call-center/elevenlabs";
import {
  applyCallInitiationFailure,
  applyConversationResult,
  type ConversationData,
} from "@/lib/call-center/outcome";

/**
 * ElevenLabs post-call webhook. Signed with HMAC (ElevenLabs-Signature);
 * the raw body must be verified before parsing. Handles:
 *  - post_call_transcription: the call happened — store transcript,
 *    summary and the agent's data-collection results, move the lead on.
 *  - call_initiation_failure: busy / no answer — retry later.
 * Anything else (e.g. post_call_audio) is acknowledged and ignored.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.ELEVENLABS_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "webhook_secret_not_configured" }, { status: 500 });

  const raw = await request.text();
  if (!verifyElevenLabsSignature(raw, request.headers.get("elevenlabs-signature"), secret)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let event: { type?: string; data?: unknown };
  try {
    event = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  try {
    if (event.type === "post_call_transcription") {
      await applyConversationResult((event.data ?? {}) as ConversationData);
    } else if (event.type === "call_initiation_failure") {
      await applyCallInitiationFailure((event.data ?? {}) as { conversation_id?: string; failure_reason?: string });
    }
  } catch (err) {
    console.error("call-center webhook failed:", err);
    // 500 so ElevenLabs retries the delivery.
    return NextResponse.json({ error: "processing_failed" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
