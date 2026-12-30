import crypto from "node:crypto";

/**
 * Bunny.net Stream integration — replaces the old YouTube-embed lesson video
 * (react-player). YouTube's iframe UI surfaces "related videos" that let a
 * student navigate off the course entirely, and its bootstrap script is slow
 * to start; Bunny's embed is a plain signed iframe with no such UI and HLS
 * adaptive playback. See docs.bunny.net/stream for the endpoints used here.
 */

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} sozlanmagan (Railway environment variables'ga qo'shing)`);
  return value;
}

const STREAM_API_BASE = "https://video.bunnycdn.com/library";

/** Verify a stored video belongs to the configured library and is playable. */
export async function isBunnyVideoPlayable(videoId: string): Promise<boolean> {
  const libraryId = process.env.BUNNY_STREAM_LIBRARY_ID?.trim();
  const apiKey = process.env.BUNNY_STREAM_API_KEY?.trim();
  const tokenKey = process.env.BUNNY_STREAM_TOKEN_AUTH_KEY?.trim();
  if (!libraryId || !apiKey || !tokenKey || !/^[0-9a-f-]{36}$/i.test(videoId)) return false;
  try {
    const response = await fetch(`${STREAM_API_BASE}/${libraryId}/videos/${videoId}`, {
      headers: { AccessKey: apiKey, Accept: "application/json" },
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    if (!response.ok) return false;
    const video = await response.json() as { status?: number; availableResolutions?: string };
    if (video.status === 5 || video.status === 6 || video.status === 8) return false;
    return video.status === 3 || video.status === 4 || Boolean(video.availableResolutions?.trim());
  } catch {
    return false;
  }
}

export type BunnyStreamConfigStatus = {
  libraryConfigured: boolean;
  apiKeyConfigured: boolean;
  tokenAuthKeyConfigured: boolean;
};

/** Reports presence only; never return or log Bunny credentials to the browser. */
export function getBunnyStreamConfigStatus(): BunnyStreamConfigStatus {
  return {
    libraryConfigured: Boolean(process.env.BUNNY_STREAM_LIBRARY_ID?.trim()),
    apiKeyConfigured: Boolean(process.env.BUNNY_STREAM_API_KEY?.trim()),
    tokenAuthKeyConfigured: Boolean(process.env.BUNNY_STREAM_TOKEN_AUTH_KEY?.trim()),
  };
}

/** Verifies the library ID and Stream API key using Bunny's read-only list call. */
export async function checkBunnyStreamConnection(): Promise<{
  apiReachable: boolean;
  tokenAuthKeyConfigured: boolean;
  error?: "missing_configuration" | "unauthorized" | "library_not_found" | "bunny_unavailable";
}> {
  const config = getBunnyStreamConfigStatus();
  if (!config.libraryConfigured || !config.apiKeyConfigured) {
    return { apiReachable: false, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured, error: "missing_configuration" };
  }

  try {
    const libraryId = requireEnv("BUNNY_STREAM_LIBRARY_ID");
    const response = await fetch(`${STREAM_API_BASE}/${libraryId}/videos?page=1&itemsPerPage=1`, {
      headers: { AccessKey: requireEnv("BUNNY_STREAM_API_KEY"), Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (response.status === 401) {
      return { apiReachable: false, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured, error: "unauthorized" };
    }
    if (response.status === 404) {
      return { apiReachable: false, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured, error: "library_not_found" };
    }
    if (!response.ok) {
      return { apiReachable: false, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured, error: "bunny_unavailable" };
    }
    return { apiReachable: true, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured };
  } catch {
    return { apiReachable: false, tokenAuthKeyConfigured: config.tokenAuthKeyConfigured, error: "bunny_unavailable" };
  }
}

/** Creates an empty video object in the library; returns its GUID (videoId). */
export async function createBunnyVideo(title: string): Promise<string> {
  const libraryId = requireEnv("BUNNY_STREAM_LIBRARY_ID");
  const apiKey = requireEnv("BUNNY_STREAM_API_KEY");

  const res = await fetch(`${STREAM_API_BASE}/${libraryId}/videos`, {
    method: "POST",
    headers: {
      AccessKey: apiKey,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error(`Bunny video yaratilmadi (${res.status})`);
  const data = (await res.json()) as { guid: string };
  return data.guid;
}

/** Permanently deletes a video from the library (used when admin removes it). */
export async function deleteBunnyVideo(videoId: string): Promise<void> {
  const libraryId = requireEnv("BUNNY_STREAM_LIBRARY_ID");
  const apiKey = requireEnv("BUNNY_STREAM_API_KEY");

  const response = await fetch(`${STREAM_API_BASE}/${libraryId}/videos/${videoId}`, {
    method: "DELETE",
    headers: { AccessKey: apiKey },
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Bunny videoni o‘chira olmadi (${response.status})`);
  }
}

/**
 * Signature the browser needs to resume-upload a file straight to Bunny's
 * TUS endpoint (video.bunnycdn.com/tusupload), bypassing our own server so
 * multi-hundred-MB lesson videos never pass through a Next.js request body.
 * Per docs.bunny.net/stream/tus-resumable-uploads: sha256(libraryId + apiKey
 * + expire + videoId), hex-encoded.
 */
export function getBunnyUploadAuth(videoId: string) {
  const libraryId = requireEnv("BUNNY_STREAM_LIBRARY_ID");
  const apiKey = requireEnv("BUNNY_STREAM_API_KEY");
  const expire = Math.floor(Date.now() / 1000) + 3600; // 1 hour to complete the upload

  const signature = crypto
    .createHash("sha256")
    .update(`${libraryId}${apiKey}${expire}${videoId}`)
    .digest("hex");

  return { libraryId, expire, signature };
}

/**
 * Signed embed-player URL (docs.bunny.net/stream/token-authentication):
 * token = sha256_hex(securityKey + videoId + expires). Regenerated on every
 * page render with a fresh few-hour expiry rather than stored, since the
 * lesson page itself already gates access.
 */
export function getBunnyEmbedUrl(videoId: string, ttlSeconds = 4 * 3600): string {
  const libraryId = requireEnv("BUNNY_STREAM_LIBRARY_ID");
  const securityKey = requireEnv("BUNNY_STREAM_TOKEN_AUTH_KEY");
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;

  const token = crypto
    .createHash("sha256")
    .update(`${securityKey}${videoId}${expires}`)
    .digest("hex");

  // preload=true tells Bunny's player to start buffering the manifest/first
  // segment as soon as the iframe loads instead of waiting for the play
  // click — without it, the black screen a student sees before playback
  // starts includes both HLS startup latency *and* this initial fetch.
  return `https://player.mediadelivery.net/embed/${libraryId}/${videoId}?token=${token}&expires=${expires}&autoplay=false&preload=true`;
}

/**
 * Same as getBunnyEmbedUrl, but never throws — a missing BUNNY_STREAM_* env
 * var would otherwise crash the whole lesson page for every visitor instead
 * of just hiding the video. Callers show a fallback when this returns null.
 */
export function getBunnyEmbedUrlSafe(videoId: string, ttlSeconds?: number): string | null {
  try {
    return getBunnyEmbedUrl(videoId, ttlSeconds);
  } catch {
    return null;
  }
}
