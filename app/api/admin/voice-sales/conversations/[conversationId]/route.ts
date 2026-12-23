import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { getVoiceConversation } from "@/lib/voice-sales/elevenlabs";

export async function GET(_request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  try {
    await requireAdmin();
    const { conversationId } = await params;
    const conversation = await getVoiceConversation(conversationId);
    return NextResponse.json(conversation, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Qo‘ng‘iroq transkriptini olib bo‘lmadi.";
    const status = message === "unauthorized" || message === "forbidden" ? 403 : 502;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
