import { createAdminClient } from "@/lib/supabase/server";
import { grantAccessForPayment } from "@/lib/payments/grant-access";

export async function settleTezCheckPayment(input: {
  paymentId: string;
  billId: string;
  amountMinor: number;
  currency: string;
}) {
  const admin = await createAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("id, provider, provider_transaction_id, amount, status, access_granted_at")
    .eq("id", input.paymentId)
    .maybeSingle();
  if (!payment || payment.provider !== "tezcheck") return "payment_not_found" as const;
  if (payment.provider_transaction_id && payment.provider_transaction_id !== input.billId) {
    return "bill_id_mismatch" as const;
  }
  if (input.currency !== "UZS" || input.amountMinor !== payment.amount * 100) {
    return "amount_or_currency_mismatch" as const;
  }
  if (payment.status === "paid" && payment.access_granted_at) return "duplicate" as const;
  if (payment.status !== "pending" && payment.status !== "paid") return "payment_not_pending" as const;

  if (payment.status === "pending") {
    const { data: transitioned, error } = await admin
      .from("payments")
      .update({ status: "paid", provider_transaction_id: input.billId })
      .eq("id", payment.id)
      .eq("provider", "tezcheck")
      .eq("status", "pending")
      .select("id")
      .maybeSingle();
    if (error) throw new Error("payment_update_failed");
    if (!transitioned) {
      const { data: latest } = await admin
        .from("payments")
        .select("status, access_granted_at")
        .eq("id", payment.id)
        .maybeSingle();
      if (latest?.status !== "paid") return "duplicate" as const;
      if (latest.access_granted_at) return "duplicate" as const;
    }
  }

  const claimCutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
  const { data: claim, error: claimError } = await admin
    .from("payments")
    .update({ access_grant_claimed_at: new Date().toISOString() })
    .eq("id", payment.id)
    .eq("provider", "tezcheck")
    .eq("status", "paid")
    .is("access_granted_at", null)
    .or(`access_grant_claimed_at.is.null,access_grant_claimed_at.lt.${claimCutoff}`)
    .select("id")
    .maybeSingle();
  if (claimError) throw new Error("access_grant_claim_failed");
  if (!claim) return "duplicate" as const;

  try {
    await grantAccessForPayment(payment.id);
    const { error } = await admin
      .from("payments")
      .update({ access_granted_at: new Date().toISOString(), access_grant_claimed_at: null })
      .eq("id", payment.id)
      .eq("status", "paid");
    if (error) throw new Error("access_grant_completion_failed");
  } catch (error) {
    await admin
      .from("payments")
      .update({ access_grant_claimed_at: null })
      .eq("id", payment.id)
      .eq("status", "paid");
    throw error;
  }
  return "paid" as const;
}
