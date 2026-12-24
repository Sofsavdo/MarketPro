import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { listCampaignCalls } from "@/lib/voice-sales/elevenlabs";

export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  try {
    await requireAdmin();
    const { campaignId } = await params;
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(campaignId)) return NextResponse.json({ error: "Kampaniya ID noto‘g‘ri." }, { status: 400 });
    const calls = await listCampaignCalls(campaignId);
    return NextResponse.json({ calls }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Qo‘ng‘iroqlarni yuklab bo‘lmadi." }, { status: 502, headers: { "Cache-Control": "private, no-store" } });
  }
}
