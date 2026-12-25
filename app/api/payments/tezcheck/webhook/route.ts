import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { revokeAccessForPayment } from "@/lib/payments/grant-access";
import { settleTezCheckPayment } from "@/lib/payments/settle-tezcheck";
import { hasTezCheckWebhookSecret, parseTezCheckEvent, verifyTezCheckWebhook } from "@/lib/payments/tezcheck";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  if (!hasTezCheckWebhookSecret()) {
    return NextResponse.json({ error: "webhook_not_configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const timestamp = request.headers.get("x-checkout-timestamp");
  const deliveryId = request.headers.get("x-checkout-delivery");
  const signatureHeader = request.headers.get("x-checkout-signature");
  if (!verifyTezCheckWebhook({ rawBody, timestamp, deliveryId, signatureHeader })) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let untrustedEvent: unknown;
  try {
    untrustedEvent = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const event = parseTezCheckEvent(untrustedEvent);
  const eventHeader = request.headers.get("x-checkout-event")?.trim();
  if (!event) {
    // TezCheck's dashboard can send a signed endpoint-check payload instead of
    // a payment event. Acknowledge only non-payment checks; never accept a
    // malformed payment event as successful.
    if (eventHeader && !eventHeader.startsWith("payment.")) {
      return NextResponse.json({ ok: true, ignored: "webhook_check" });
    }
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  // Test-provider events are signed and structurally valid, but may use sample
  // references rather than one of our payment UUIDs. Acknowledge them before
  // looking up a local payment. They can never grant or revoke access.
  if (event.environment !== "live") {
    return NextResponse.json({ ok: true, ignored: "test_payment" });
  }

  if (!UUID_PATTERN.test(event.externalReference)) {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  const admin = await createAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("id, provider, provider_transaction_id, amount, status, access_granted_at")
    .eq("id", event.externalReference)
    .maybeSingle();
  if (!payment || payment.provider !== "tezcheck") {
    return NextResponse.json({ error: "payment_not_found" }, { status: 404 });
  }

  if (payment.provider_transaction_id && payment.provider_transaction_id !== event.billId) {
    return NextResponse.json({ error: "bill_id_mismatch" }, { status: 409 });
  }

  if (event.type === "payment.succeeded") {
    try {
      const result = await settleTezCheckPayment({
        paymentId: event.externalReference,
        billId: event.billId,
        amountMinor: event.amountMinor,
        currency: event.currency,
      });
      if (result === "amount_or_currency_mismatch" || result === "bill_id_mismatch") {
        return NextResponse.json({ error: result }, { status: 409 });
      }
      if (result === "payment_not_found") return NextResponse.json({ error: result }, { status: 404 });
      return NextResponse.json({ ok: true, result });
    } catch (error) {
      console.error(`[tezcheck/webhook] Access grant failed for ${payment.id}:`, error);
      return NextResponse.json({ error: "access_grant_failed" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (["payment.failed", "payment.canceled", "payment.expired"].includes(event.type)) {
    if (payment.status !== "pending") return NextResponse.json({ ok: true, ignored: "payment_not_pending" });
    const { error } = await admin
      .from("payments")
      .update({ status: "failed", provider_transaction_id: event.billId })
      .eq("id", payment.id)
      .eq("provider", "tezcheck")
      .eq("status", "pending");
    if (error) return NextResponse.json({ error: "payment_update_failed" }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (["payment.refunded", "payment.charged_back"].includes(event.type)) {
    if (payment.status !== "paid") return NextResponse.json({ ok: true, ignored: "payment_not_paid" });
    const { data: transitioned, error } = await admin
      .from("payments")
      .update({ status: "refunded" })
      .eq("id", payment.id)
      .eq("provider", "tezcheck")
      .eq("status", "paid")
      .select("id")
      .maybeSingle();
    if (error) return NextResponse.json({ error: "refund_update_failed" }, { status: 500 });
    if (transitioned) await revokeAccessForPayment(payment.id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true, ignored: event.type });
}
