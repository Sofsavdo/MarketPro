import { NextRequest, NextResponse } from "next/server";

/**
 * Retired legacy endpoint. Weekly multi-agent meetings duplicated report
 * generation and caused model calls without a concrete admin request. Keep
 * the route temporarily so an old Supabase cron job receives a clear stop
 * response instead of spending tokens.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "cron_secret_not_configured" }, { status: 500 });
  }
  if (request.headers.get("x-cron-secret") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { error: "weekly_meeting_disabled", message: "Haftalik AI yig‘ilishi o‘chirilgan. Umumiy topshiriqni AI yordamchiga yuboring." },
    { status: 410 },
  );
}
