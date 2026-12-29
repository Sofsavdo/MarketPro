import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/lms/admin-actions";
import { checkBunnyStreamConnection, getBunnyStreamConfigStatus } from "@/lib/video/bunny";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const config = getBunnyStreamConfigStatus();
  const connection = await checkBunnyStreamConnection();
  return NextResponse.json({ ...config, ...connection }, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
