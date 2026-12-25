export const FIRST_VISIT_OFFER_SLUG = "uzum-market";
export const FIRST_VISIT_OFFER_DURATION_MS = 2 * 60 * 60 * 1000;
export const FIRST_VISIT_OFFER_SALE_PRICE = 299_000;
export const FIRST_VISIT_OFFER_REGULAR_PRICE = 699_000;
export const FIRST_VISIT_OFFER_COOKIE = "izdosh_first_visit_offer";

export type FirstVisitOfferStatus = "loading" | "active" | "expired" | "unavailable" | "purchased";

export type FirstVisitOfferSnapshot = {
  status: FirstVisitOfferStatus;
  courseId: string | null;
  salePrice: number;
  regularPrice: number;
  remainingSeconds: number;
};
