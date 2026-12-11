import type { PlaylistCandidate } from "./playlist-builder";

const GOOGLE_IDENTITY_SCRIPT = "https://accounts.google.com/gsi/client";
const YOUTUBE_SCOPE = "https://www.googleapis.com/auth/youtube";

type GoogleTokenResponse = { access_token?: string; error?: string; error_description?: string };
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type GoogleIdentity = {
  accounts: {
    oauth2: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: { type?: string }) => void;
      }) => GoogleTokenClient;
    };
  };
};

declare global {
  interface Window { google?: GoogleIdentity; }
}

let identityPromise: Promise<void> | null = null;

async function loadGoogleIdentity(): Promise<void> {
  if (window.google?.accounts.oauth2) return;
  if (!identityPromise) {
    identityPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GOOGLE_IDENTITY_SCRIPT}"]`);
      const script = existing ?? document.createElement("script");
      const timeout = window.setTimeout(() => reject(new Error("Google Identity Services did not load in time.")), 15000);
      script.addEventListener("load", () => { window.clearTimeout(timeout); resolve(); }, { once: true });
      script.addEventListener("error", () => { window.clearTimeout(timeout); reject(new Error("Could not load Google's authorization library.")); }, { once: true });
      if (!existing) {
        script.src = GOOGLE_IDENTITY_SCRIPT;
        script.async = true;
        script.defer = true;
        document.head.append(script);
      }
    }).catch((error: unknown) => {
      identityPromise = null;
      throw error;
    });
  }
  await identityPromise;
  if (!window.google?.accounts.oauth2) throw new Error("Google Identity Services is unavailable.");
}

export function prepareGoogleIdentity(): Promise<void> { return loadGoogleIdentity(); }

export function requestYouTubeAccessToken(clientId: string): Promise<string> {
  if (!clientId.trim().endsWith(".apps.googleusercontent.com")) {
    throw new Error("Enter a valid Google OAuth web client ID.");
  }
  if (!window.google?.accounts.oauth2) return loadGoogleIdentity().then(() => requestYouTubeAccessToken(clientId));
  return new Promise((resolve, reject) => {
    const client = window.google?.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: YOUTUBE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token) {
          reject(new Error(response.error_description ?? response.error ?? "Google authorization failed."));
          return;
        }
        resolve(response.access_token);
      },
      error_callback: (error) => reject(new Error(error.type ?? "Google authorization popup failed.")),
    });
    if (!client) {
      reject(new Error("Google authorization could not be initialized."));
      return;
    }
    client.requestAccessToken({ prompt: "consent" });
  });
}

async function youtubeRequest<T>(path: string, token: string, body?: unknown): Promise<T> {
  const response = await fetch(`https://youtube.googleapis.com/youtube/v3/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const payload = await response.json() as { error?: { message?: string; errors?: { reason?: string }[] }; id?: string };
  if (!response.ok) {
    const reason = payload.error?.errors?.[0]?.reason;
    throw new Error(reason ? `${reason}: ${payload.error?.message ?? response.statusText}` : payload.error?.message ?? `YouTube API request failed (${response.status}).`);
  }
  return payload as T;
}

export function extractYouTubeVideoId(value: string): string | null {
  const candidate = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (["youtube.com", "www.youtube.com", "music.youtube.com", "m.youtube.com"].includes(host)) {
      const id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed)\/([^/]+)/)?.[1];
      return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
  } catch {
    return null;
  }
  return null;
}

export interface YouTubePublishResult {
  readonly playlistId: string;
  readonly playlistUrl: string;
  readonly added: number;
  readonly skippedWithoutVideoId: number;
  readonly skippedDuplicateVideoId: number;
  readonly failed: readonly { title: string; reason: string }[];
}

export async function publishYouTubePlaylist(
  title: string,
  description: string,
  tracks: readonly PlaylistCandidate[],
  accessToken: string,
  onProgress?: (added: number, total: number) => void,
): Promise<YouTubePublishResult> {
  const unique: PlaylistCandidate[] = [];
  const seen = new Set<string>();
  let skippedWithoutVideoId = 0;
  let skippedDuplicateVideoId = 0;
  for (const candidate of tracks) {
    const id = candidate.track.videoId;
    if (!id) {
      skippedWithoutVideoId += 1;
    } else if (seen.has(id)) {
      skippedDuplicateVideoId += 1;
    } else {
      seen.add(id);
      unique.push(candidate);
    }
  }
  if (!unique.length) {
    throw new Error("None of the selected tracks has an original YouTube video ID. Resolve tracks before publishing.");
  }
  const created = await youtubeRequest<{ id?: string }>("playlists?part=snippet,status", accessToken, {
    snippet: {
      title: title.trim().slice(0, 150) || "MERET Mix",
      description: description.slice(0, 5000),
    },
    status: { privacyStatus: "private" },
  });
  if (!created.id) throw new Error("YouTube created a response without a playlist ID.");
  let added = 0;
  let attempted = 0;
  const failed: { title: string; reason: string }[] = [];
  for (const candidate of unique) {
    const videoId = candidate.track.videoId;
    if (!videoId) continue;
    try {
      await youtubeRequest("playlistItems?part=snippet", accessToken, {
        snippet: {
          playlistId: created.id,
          resourceId: { kind: "youtube#video", videoId },
        },
      });
      added += 1;
    } catch (error) {
      failed.push({
        title: candidate.track.track,
        reason: error instanceof Error ? error.message : "Unknown YouTube API error",
      });
    }
    attempted += 1;
    onProgress?.(attempted, unique.length);
  }
  return {
    playlistId: created.id,
    playlistUrl: `https://music.youtube.com/playlist?list=${encodeURIComponent(created.id)}`,
    added,
    skippedWithoutVideoId,
    skippedDuplicateVideoId,
    failed,
  };
}
