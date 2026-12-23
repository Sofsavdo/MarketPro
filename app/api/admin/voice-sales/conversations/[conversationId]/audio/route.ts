import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { getVoiceConversationAudio } from "@/lib/voice-sales/elevenlabs";

export async function GET(_request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    await requireAdmin();
    const { conversationId } = await params;
    const { audio, contentType } = await getVoiceConversationAudio(conversationId);
    return new Response(audio, { headers: { "Content-Type": contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Qo‘ng‘iroq yozuvini olib bo‘lmadi.";
    const status = message === "unauthorized" || message === "forbidden" ? 403 : 502;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
