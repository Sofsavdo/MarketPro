import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

export const VIDEO_BUCKET = "lesson-videos-private";
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HLS_FILE_PATTERN = /^(index\.m3u8|key\.bin|seg_\d{5}\.ts)$/;

export function privateHlsId(value: string | null | undefined): string | null {
  if (!value?.startsWith("hls:")) return null;
  const id = value.slice(4);
  return UUID_PATTERN.test(id) ? id : null;
}

/** Accept only the single rendition VOD format produced by prepare-lesson-video. */
export function parsePrivatePlaylist(text: string): { lines: string[]; segments: string[] } | null {
  const lines = text.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
  if (lines[0] !== "#EXTM3U" || !lines.includes("#EXT-X-ENDLIST")) return null;
  const keyLines = lines.filter(l => l.startsWith("#EXT-X-KEY:"));
  if (keyLines.length !== 1 || !/^#EXT-X-KEY:METHOD=AES-128,URI="key\.bin"(,IV=0x[0-9a-fA-F]{32})?$/.test(keyLines[0])) return null;
  const segments = lines.filter(l => !l.startsWith("#"));
  if (!segments.length || segments.length > 2000 || new Set(segments).size !== segments.length ||
      segments.some(l => !/^seg_\d{5}\.ts$/.test(l))) return null;
  const allowed = /^(#EXTM3U|#EXT-X-VERSION:\d+|#EXT-X-TARGETDURATION:\d+|#EXT-X-MEDIA-SEQUENCE:\d+|#EXT-X-PLAYLIST-TYPE:VOD|#EXT-X-INDEPENDENT-SEGMENTS|#EXT-X-ENDLIST|#EXTINF:[\d.]+,.*|#EXT-X-KEY:METHOD=AES-128,URI="key\.bin"(,IV=0x[0-9a-fA-F]{32})?|seg_\d{5}\.ts)$/;
  return lines.every(l => allowed.test(l)) ? { lines, segments } : null;
}

export async function inspectPrivateHls(lessonId: string, packageId: string) {
  if (!UUID_PATTERN.test(lessonId) || !UUID_PATTERN.test(packageId)) return null;
  const admin = await createAdminClient();
  const bucket = admin.storage.from(VIDEO_BUCKET);
  const prefix = `${lessonId}/${packageId}`;
  const { data: manifest, error } = await bucket.download(`${prefix}/index.m3u8`);
  if (error || !manifest) return null;
  const parsed = parsePrivatePlaylist(await manifest.text());
  return parsed ? { bucket, prefix, ...parsed } : null;
}

export async function isPrivateHlsPlayable(lessonId: string, packageId: string) {
  const info = await inspectPrivateHls(lessonId, packageId);
  if (!info) return false;
  const { data: key } = await info.bucket.download(`${info.prefix}/key.bin`);
  return key?.size === 16;
}
