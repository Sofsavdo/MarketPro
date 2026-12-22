import { normalizePhone } from "@/lib/utils";

/**
 * Call-center phone numbers are stored digits-only with the 998 country
 * code (e.g. "998901234567") — the same shape profiles.phone uses (see
 * lib/utils.ts#normalizePhone), so a lead can be matched to a registered
 * student by plain equality.
 */
export function toCcPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const digits = normalizePhone(input);
  return /^998\d{9}$/.test(digits) ? digits : null;
}

/** "+998901234567" — the E.164 form telephony providers expect. */
export function toE164(ccPhone: string): string {
  return `+${ccPhone}`;
}

/** "+998 90 123 45 67" for display in the admin panel. */
export function formatCcPhone(ccPhone: string): string {
  const m = ccPhone.match(/^998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : `+${ccPhone}`;
}
