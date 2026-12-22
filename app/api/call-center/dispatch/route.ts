import { NextRequest, NextResponse } from "next/server";
import { dispatchDueCalls } from "@/lib/call-center/dispatcher";
import { safeEqual } from "@/lib/call-center/elevenlabs";

/**
 * Dispatcher tick — called every minute by a Supabase pg_cron job (see the
 * AI call center section of supabase/schema.sql). Each tick can place real,
 * paid phone calls, so it only runs with the shared CRON_SECRET.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "cron_secret_not_configured" }, { status: 500 });
  if (!safeEqual(request.headers.get("x-cron-secret"), secret)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const result = await dispatchDueCalls();
  return NextResponse.json(result);
}
