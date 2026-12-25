import { NextResponse } from "next/server";

// Checkout creation is closed. The separate webhook endpoint remains available
// only to finish or reconcile transactions created before this change.
export async function POST() {
  return NextResponse.json({ error: "payment_method_unavailable" }, { status: 410 });
}
