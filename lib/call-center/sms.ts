/**
 * Optional SMS delivery through Eskiz.uz (the SMS gateway most Uzbek
 * businesses use). When ESKIZ_EMAIL / ESKIZ_PASSWORD aren't set this is a
 * no-op that reports `sent: false`, and the admin panel shows the link so an
 * operator can send it by hand. Note that Eskiz only delivers texts whose
 * wording has been approved as a template in the Eskiz cabinet.
 */
const ESKIZ_BASE = "https://notify.eskiz.uz/api";

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getEskizToken(): Promise<string | null> {
  const email = process.env.ESKIZ_EMAIL;
  const password = process.env.ESKIZ_PASSWORD;
  if (!email || !password) return null;
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;

  const form = new FormData();
  form.set("email", email);
  form.set("password", password);
  const res = await fetch(`${ESKIZ_BASE}/auth/login`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { data?: { token?: string } } | null;
  const token = body?.data?.token;
  if (!token) return null;
  // Eskiz tokens last 30 days; refresh well before that.
  cachedToken = { value: token, expiresAt: Date.now() + 20 * 24 * 60 * 60 * 1000 };
  return token;
}

export async function sendSms(ccPhone: string, message: string): Promise<{ sent: boolean; error?: string }> {
  try {
    const token = await getEskizToken();
    if (!token) return { sent: false, error: "sms_not_configured" };

    const form = new FormData();
    form.set("mobile_phone", ccPhone);
    form.set("message", message);
    form.set("from", process.env.ESKIZ_FROM ?? "4546");
    const res = await fetch(`${ESKIZ_BASE}/message/sms/send`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { sent: false, error: `eskiz_http_${res.status}` };
    return { sent: true };
  } catch (err) {
    return { sent: false, error: err instanceof Error ? err.message : "sms_error" };
  }
}
