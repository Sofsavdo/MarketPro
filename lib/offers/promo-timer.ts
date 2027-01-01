import { createHmac, timingSafeEqual } from "node:crypto";

export const PROMO_OFFER_DURATION_MS = 59 * 60 * 1000;
export const PROMO_OFFER_COOKIE = "izdosh_promo_offer";

export type PromoOfferClaims = {
  courseId: string;
  tier: "start" | "standard" | "pro";
  code: string;
  startedAt: number;
  expiresAt: number;
};

function getSecret() {
  return process.env.PROMO_OFFER_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createPromoOfferToken(claims: PromoOfferClaims) {
  const secret = getSecret();
  if (!secret) return null;
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function readPromoOfferToken(token?: string): PromoOfferClaims | null {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return null;
  const expected = Buffer.from(sign(payload, secret));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<PromoOfferClaims>;
    if (
      typeof claims.courseId !== "string" ||
      !["start", "standard", "pro"].includes(claims.tier ?? "") ||
      typeof claims.code !== "string" ||
      claims.code !== claims.code.toUpperCase() ||
      !Number.isSafeInteger(claims.startedAt) ||
      !Number.isSafeInteger(claims.expiresAt) ||
      (claims.expiresAt as number) - (claims.startedAt as number) !== PROMO_OFFER_DURATION_MS
    ) return null;
    return claims as PromoOfferClaims;
  } catch {
    return null;
  }
}
