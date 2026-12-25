import { createHmac, timingSafeEqual } from "node:crypto";
import {
  FIRST_VISIT_OFFER_COOKIE,
  FIRST_VISIT_OFFER_DURATION_MS,
} from "@/lib/offers/first-visit-config";

type FirstVisitOfferClaims = {
  courseId: string;
  startedAt: number;
  expiresAt: number;
};

function signingSecret() {
  return process.env.PROMO_OFFER_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || null;
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createFirstVisitOfferToken(courseId: string, now = Date.now()) {
  const secret = signingSecret();
  if (!secret) return null;

  const claims: FirstVisitOfferClaims = {
    courseId,
    startedAt: now,
    expiresAt: now + FIRST_VISIT_OFFER_DURATION_MS,
  };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return `${payload}.${signature(payload, secret)}`;
}

export function readFirstVisitOfferToken(token: string | undefined): FirstVisitOfferClaims | null {
  if (!token) return null;
  const secret = signingSecret();
  if (!secret) return null;

  const [payload, suppliedSignature, extra] = token.split(".");
  if (!payload || !suppliedSignature || extra) return null;

  const expectedSignature = signature(payload, secret);
  const expected = Buffer.from(expectedSignature);
  const supplied = Buffer.from(suppliedSignature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Partial<FirstVisitOfferClaims>;
    if (
      typeof claims.courseId !== "string" ||
      !Number.isSafeInteger(claims.startedAt) ||
      !Number.isSafeInteger(claims.expiresAt) ||
      (claims.expiresAt as number) <= (claims.startedAt as number) ||
      (claims.expiresAt as number) - (claims.startedAt as number) !== FIRST_VISIT_OFFER_DURATION_MS
    ) {
      return null;
    }
    return claims as FirstVisitOfferClaims;
  } catch {
    return null;
  }
}

export { FIRST_VISIT_OFFER_COOKIE };
