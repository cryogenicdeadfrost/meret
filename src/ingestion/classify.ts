import type { ImportScope, NormalizedEvent, TakeoutRecord, TakeoutSource } from "../types/takeout";

function classifySource(header: string | undefined): TakeoutSource {
  const normalized = header?.trim().toLocaleLowerCase();
  if (normalized === "youtube music") return "youtube-music";
  if (normalized === "youtube") return "youtube";
  return "unknown";
}

function extractVideoId(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!["youtube.com", "music.youtube.com", "www.youtube.com"].includes(parsed.hostname)) return null;
    return parsed.searchParams.get("v");
  } catch {
    return null;
  }
}

function isCommunityPostUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).pathname.startsWith("/post/");
  } catch {
    return false;
  }
}

function extractTitle(rawTitle: string | undefined): string | null {
  if (!rawTitle) return null;
  const title = rawTitle.replace(/^(Watched|Viewed)\s+/i, "").trim();
  if (!title || /^https?:\/\//i.test(title)) return null;
  return title;
}

export function normalizeRecord(record: TakeoutRecord, eventIndex: number): NormalizedEvent {
  const rawTitle = record.title ?? "";
  const channel = record.subtitles?.[0];
  const titleUrl = record.titleUrl;
  const timestampMs = record.time ? Date.parse(record.time) : null;

  return {
    eventIndex,
    source: classifySource(record.header),
    rawTitle,
    title: extractTitle(rawTitle),
    videoId: extractVideoId(titleUrl),
    rawChannel: channel?.name ?? null,
    channelUrl: channel?.url ?? null,
    timestampMs: timestampMs !== null && Number.isFinite(timestampMs) ? timestampMs : null,
    isCommunityPost: isCommunityPostUrl(titleUrl),
    isWatchedEvent: /^(Watched|Viewed)\s+/i.test(rawTitle),
  };
}

export function isInScope(event: NormalizedEvent, scope: ImportScope): boolean {
  if (scope === "all") return event.source !== "unknown";
  return event.source === scope;
}
