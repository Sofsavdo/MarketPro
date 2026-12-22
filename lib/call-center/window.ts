import { APP_TIME_ZONE } from "@/lib/utils";

type WindowConfig = { call_window_start: number; call_window_end: number };

/** Current hour (0–23) on Tashkent's clock, whatever the server's own zone. */
export function tashkentHour(now = new Date()): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return Number(hour);
}

/**
 * Outbound calls are only placed inside the organization's window. The
 * defaults (09:00–18:00) follow the Uzbekistan rule in force since
 * 2026-11-01 that bans advertising calls between 18:00 and 09:00 — an admin
 * can narrow the window but the settings action refuses to widen it past
 * those limits (see lib/call-center/actions.ts#saveCcSettings).
 */
export function isWithinCallWindow(org: WindowConfig, now = new Date()): boolean {
  const hour = tashkentHour(now);
  return hour >= org.call_window_start && hour < org.call_window_end;
}

export const LEGAL_WINDOW_START = 9;
export const LEGAL_WINDOW_END = 18;
