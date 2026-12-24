import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { listCampaigns } from "@/lib/voice-sales/elevenlabs";

export async function GET() {
  try {
    await requireAdmin();
    const campaigns = await listCampaigns();
    return NextResponse.json({ campaigns }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Kampaniyalarni yuklab bo‘lmadi." }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
