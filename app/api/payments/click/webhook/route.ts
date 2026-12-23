import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import {
  verifyClickSignature,
  ClickError,
  type ClickWebhookBody,
} from "@/lib/payments/click";
import { grantAccessForPayment } from "@/lib/payments/grant-access";

// Click calls this endpoint twice per transaction: once with `action=0`
// (Prepare) and once with `action=1` (Complete), as x-www-form-urlencoded.
// See https://docs.click.uz/en/click-api-request/
export async function POST(request: NextRequest) {
  const form = await request.formData();
  const body = Object.fromEntries(form.entries()) as unknown as ClickWebhookBody;

  if (!verifyClickSignature(body)) {
    return NextResponse.json({ error: ClickError.SIGN_CHECK_FAILED, error_note: "Invalid sign" });
  }

  const admin = await createAdminClient();
  // merchant_trans_id is the order_number we handed Click at checkout (see
  // buildClickCheckoutUrl) — a short sequential reference, not payments.id.
  const { data: payment } = await admin
    .from("payments")
    .select("*")
    .eq("order_number", Number(body.merchant_trans_id))
    .maybeSingle();

  if (!payment) {
    return NextResponse.json({
      error: ClickError.TRANSACTION_NOT_FOUND,
      error_note: "Payment not found",
    });
  }

  if (Number(body.amount) !== payment.amount) {
    return NextResponse.json({
      error: ClickError.INVALID_AMOUNT,
      error_note: "Amount mismatch",
    });
  }

  if (body.action !== "0" && body.action !== "1") {
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      error: ClickError.ACTION_NOT_FOUND,
      error_note: "Unknown action",
    });
  }

  const isPrepare = body.action === "0";

  if (isPrepare) {
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      merchant_prepare_id: payment.id,
      error: ClickError.SUCCESS,
      error_note: "Success",
    });
  }

  if (body.merchant_prepare_id !== payment.id) {
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      error: ClickError.TRANSACTION_NOT_FOUND,
      error_note: "Prepared transaction not found",
    });
  }

  const clickError = Number(body.error);
  if (!Number.isFinite(clickError) || clickError !== ClickError.SUCCESS) {
    await admin
      .from("payments")
      .update({ status: "failed", provider_transaction_id: body.click_trans_id })
      .eq("id", payment.id)
      .eq("status", "pending");
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      merchant_confirm_id: payment.id,
      error: ClickError.TRANSACTION_CANCELLED,
      error_note: body.error_note || "Click transaction failed",
    });
  }

  if (payment.status === "paid") {
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      error: ClickError.ALREADY_PAID,
      error_note: "Already paid",
    });
  }

  const { data: transitionedPayment, error: updateError } = await admin
    .from("payments")
    .update({ status: "paid", provider_transaction_id: body.click_trans_id })
    .eq("id", payment.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (updateError) {
    return NextResponse.json(
      { error: ClickError.FAILED_TO_UPDATE, error_note: "Payment update failed" },
      { status: 500 },
    );
  }
  if (!transitionedPayment) {
    return NextResponse.json({
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      error: ClickError.ALREADY_PAID,
      error_note: "Already paid or no longer pending",
    });
  }

  try {
    await grantAccessForPayment(payment.id);
  } catch (error) {
    console.error(`Click payment access grant failed for ${payment.id}:`, error);
    return NextResponse.json(
      { error: ClickError.FAILED_TO_UPDATE, error_note: "Access grant failed" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    click_trans_id: body.click_trans_id,
    merchant_trans_id: body.merchant_trans_id,
    merchant_confirm_id: payment.id,
    error: ClickError.SUCCESS,
    error_note: "Success",
  });
}
