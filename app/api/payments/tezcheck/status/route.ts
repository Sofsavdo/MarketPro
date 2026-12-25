import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { fetchTezCheckBill } from "@/lib/payments/tezcheck";
import { settleTezCheckPayment } from "@/lib/payments/settle-tezcheck";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null) as { paymentId?: unknown } | null;
  const requestedId = typeof body?.paymentId === "string" ? body.paymentId : null;
  if (requestedId && !UUID_PATTERN.test(requestedId)) {
    return NextResponse.json({ error: "invalid_payment_id" }, { status: 400 });
  }

  let query = supabase
    .from("payments")
    .select("id, provider_transaction_id, amount, status")
    .eq("user_id", user.id)
    .eq("provider", "tezcheck")
    .order("created_at", { ascending: false })
    .limit(1);
  if (requestedId) query = query.eq("id", requestedId);
  else query = query.gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

  const { data: payment } = await query.maybeSingle();
  if (!payment) return NextResponse.json({ status: "not_found" }, { status: 404 });
  if (payment.status === "paid") return NextResponse.json({ status: "paid" });
  if (payment.status !== "pending" || !payment.provider_transaction_id) {
    return NextResponse.json({ status: payment.status });
  }

  try {
    const bill = await fetchTezCheckBill(payment.provider_transaction_id);
    if (bill.externalReference !== payment.id || bill.billId !== payment.provider_transaction_id) {
      return NextResponse.json({ error: "bill_mismatch" }, { status: 409 });
    }
    if (!bill.paid) return NextResponse.json({ status: "pending" });
    if (bill.environment !== "live") return NextResponse.json({ status: "test_payment" });

    const result = await settleTezCheckPayment({
      paymentId: payment.id,
      billId: bill.billId,
      amountMinor: bill.amountMinor,
      currency: bill.currency,
    });
    if (result === "amount_or_currency_mismatch" || result === "bill_id_mismatch") {
      return NextResponse.json({ error: result }, { status: 409 });
    }
    return NextResponse.json({ status: result === "paid" || result === "duplicate" ? "paid" : result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "tezcheck_status_failed";
    console.error("[tezcheck/status] Bill reconciliation failed:", message);
    return NextResponse.json({ error: "tezcheck_status_failed" }, { status: 502 });
  }
}
