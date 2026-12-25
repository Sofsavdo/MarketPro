import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { testTezCheckConnection } from "@/lib/payments/tezcheck";

export async function GET() {
  try {
    await requireAdmin();
    await testTezCheckConnection();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "tezcheck_connection_failed";
    if (message === "unauthorized" || message === "forbidden") {
      return NextResponse.json({ error: message }, { status: message === "unauthorized" ? 401 : 403 });
    }
    if (message === "tezcheck_not_configured") {
      return NextResponse.json({ error: message }, { status: 503 });
    }
    console.error("[admin/tezcheck-status] Connection check failed:", message);
    return NextResponse.json({ error: "tezcheck_connection_failed" }, { status: 502 });
  }
}
