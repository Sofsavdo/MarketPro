import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { createAgentTestSignedUrl } from "@/lib/voice-sales/elevenlabs";

export async function GET() {
  try {
    await requireAdmin();
    const signedUrl = await createAgentTestSignedUrl();
    return NextResponse.json({ signedUrl }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Test sessiyasini ochib bo‘lmadi.";
    const status = message === "unauthorized" || message === "forbidden" ? 403 : 502;
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "private, no-store" } });
  }
}
