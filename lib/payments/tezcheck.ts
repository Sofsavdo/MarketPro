import { createHmac, timingSafeEqual } from "node:crypto";

const TEZCHECK_API = "https://api.tezcheck.uz/api/merchant/v1";

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getConfig() {
  const token = process.env.TEZCHECK_API_TOKEN?.trim();
  const cashDeskCode = process.env.TEZCHECK_CASH_DESK_CODE?.trim();
  if (!token || !cashDeskCode) throw new Error("tezcheck_not_configured");
  return { token, cashDeskCode };
}

export function getTezCheckStatus() {
  return {
    apiConfigured: Boolean(process.env.TEZCHECK_API_TOKEN?.trim() && process.env.TEZCHECK_CASH_DESK_CODE?.trim()),
    webhookConfigured: Boolean(process.env.TEZCHECK_WEBHOOK_SECRET?.trim()),
  };
}

export function isTezCheckReady() {
  const status = getTezCheckStatus();
  return status.apiConfigured && status.webhookConfigured;
}

export async function testTezCheckConnection() {
  const { token, cashDeskCode } = getConfig();
  const response = await fetch(`${TEZCHECK_API}/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Cash-Desk-Code": cashDeskCode,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`tezcheck_http_${response.status}`);
  return true;
}

export async function fetchTezCheckBill(billId: string) {
  const { token, cashDeskCode } = getConfig();
  const response = await fetch(`${TEZCHECK_API}/bills/${encodeURIComponent(billId)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Cash-Desk-Code": cashDeskCode,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`tezcheck_http_${response.status}`);
  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : null;
  const bill = data && isRecord(data.bill) ? data.bill : null;
  const payment = data && isRecord(data.payment) ? data.payment : null;
  if (
    !bill ||
    typeof bill.id !== "string" ||
    typeof bill.external_reference !== "string" ||
    typeof bill.amount_minor !== "number" ||
    typeof bill.currency !== "string" ||
    typeof bill.paid !== "boolean" ||
    typeof bill.environment !== "string"
  ) {
    throw new Error("tezcheck_invalid_bill_status");
  }
  return {
    billId: bill.id,
    externalReference: bill.external_reference,
    amountMinor: bill.amount_minor,
    currency: bill.currency,
    paid: bill.paid,
    environment: bill.environment,
    paymentState: payment && typeof payment.state === "string" ? payment.state : null,
  };
}

export function hasTezCheckWebhookSecret() {
  return Boolean(process.env.TEZCHECK_WEBHOOK_SECRET?.trim());
}

export async function createTezCheckBill(input: {
  paymentId: string;
  amountSom: number;
  title: string;
}) {
  const amountMinor = input.amountSom * 100;
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new Error("tezcheck_invalid_amount");
  }
  const { token, cashDeskCode } = getConfig();
  const response = await fetch(`${TEZCHECK_API}/bills`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Cash-Desk-Code": cashDeskCode,
      "Idempotency-Key": `izdosh-${input.paymentId}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      amount_minor: amountMinor,
      title: input.title.slice(0, 191),
      external_reference: input.paymentId,
      return_url: `${(process.env.NEXT_PUBLIC_SITE_URL || "https://izdosh.uz").replace(/\/$/, "")}/uz/dashboard?payment=return`,
    }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    const code = error && typeof error.code === "string" ? error.code : `http_${response.status}`;
    throw new Error(`tezcheck_${code}`);
  }

  const data = isRecord(payload) && isRecord(payload.data) ? payload.data : null;
  const bill = data && isRecord(data.bill) ? data.bill : null;
  const billId = bill && typeof bill.id === "string" ? bill.id : "";
  const paymentUrl = data && typeof data.payment_url === "string" ? data.payment_url : "";
  if (!billId || !paymentUrl) throw new Error("tezcheck_invalid_bill_response");

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(paymentUrl);
  } catch {
    throw new Error("tezcheck_invalid_payment_url");
  }
  if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
    throw new Error("tezcheck_invalid_payment_url");
  }

  return { billId, paymentUrl };
}

export function verifyTezCheckWebhook(input: {
  rawBody: string;
  timestamp: string | null;
  deliveryId: string | null;
  signatureHeader: string | null;
  nowSeconds?: number;
}) {
  const secret = process.env.TEZCHECK_WEBHOOK_SECRET?.trim();
  if (!secret || !input.timestamp || !input.deliveryId || !input.signatureHeader) return false;
  if (!/^\d{1,12}$/.test(input.timestamp)) return false;

  const timestamp = Number(input.timestamp);
  const nowSeconds = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;

  const expected = `v1=${createHmac("sha256", secret)
    .update(`${input.timestamp}.${input.deliveryId}.${input.rawBody}`, "utf8")
    .digest("hex")}`;

  return input.signatureHeader.split(",").some((candidate) => {
    const signature = candidate.trim().toLowerCase();
    if (!/^v1=[a-f0-9]{64}$/i.test(signature)) return false;
    const expectedBytes = Buffer.from(expected, "utf8");
    const actualBytes = Buffer.from(signature, "utf8");
    return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes);
  });
}

export function parseTezCheckEvent(value: unknown) {
  if (!isRecord(value) || !isRecord(value.data)) return null;
  const data = value.data;
  if (
    typeof value.id !== "string" ||
    typeof value.type !== "string" ||
    typeof data.external_reference !== "string" ||
    typeof data.bill_id !== "string" ||
    typeof data.amount_minor !== "number" ||
    typeof data.currency !== "string" ||
    typeof data.environment !== "string"
  ) {
    return null;
  }
  return {
    id: value.id,
    type: value.type,
    externalReference: data.external_reference,
    billId: data.bill_id,
    amountMinor: data.amount_minor,
    currency: data.currency,
    environment: data.environment,
  };
}
