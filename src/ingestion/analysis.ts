import { normalizeRecord, isInScope } from "./classify";
import type { ImportDiagnostics, ImportScope, NormalizedEvent, TakeoutRecord } from "../types/takeout";
import type { DailyCount, ImportSummary, RankedItem } from "../types/analysis";
import { readJsonArray } from "./stream-json-array";
import { shannonEntropy, simpsonConcentration } from "../engine/statistics/diversity";

export type AnalysisProgress = (bytesRead: number, totalBytes: number, records: number) => void;

function topItems(counts: Map<string, number>, limit = 8): RankedItem[] {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export async function analyseTakeout(
  file: File,
  scope: ImportScope,
  onProgress?: AnalysisProgress,
): Promise<ImportSummary> {
  const channelCounts = new Map<string, number>();
  const trackCounts = new Map<string, number>();
  const dayCounts = new Map<string, number>();
  const videoIds = new Set<string>();
  const trackKeys = new Set<string>();
  const channels = new Set<string>();
  let totalRecords = 0;
  let musicEvents = 0;
  let youtubeEvents = 0;
  let excludedCommunityPosts = 0;
  let missingTimestamp = 0;
  let missingTitle = 0;
  let unknownSource = 0;
  let minTime = Number.POSITIVE_INFINITY;
  let maxTime = Number.NEGATIVE_INFINITY;

  await readJsonArray<TakeoutRecord>(file, (record, eventIndex) => {
    totalRecords += 1;
    const event: NormalizedEvent = normalizeRecord(record, eventIndex);
    if (event.source === "unknown") {
      unknownSource += 1;
      return;
    }
    if (!isInScope(event, scope)) return;
    if (event.source === "youtube-music") musicEvents += 1;
    else youtubeEvents += 1;
    if (event.isCommunityPost) {
      excludedCommunityPosts += 1;
      return;
    }
    if (event.timestampMs === null) missingTimestamp += 1;
    else {
      minTime = Math.min(minTime, event.timestampMs);
      maxTime = Math.max(maxTime, event.timestampMs);
      const date = new Date(event.timestampMs).toISOString().slice(0, 10);
      dayCounts.set(date, (dayCounts.get(date) ?? 0) + 1);
    }
    if (!event.title) {
      missingTitle += 1;
      return;
    }
    if (event.videoId) videoIds.add(event.videoId);
    const channel = event.rawChannel?.trim() || "Unknown channel";
    channels.add(channel);
    channelCounts.set(channel, (channelCounts.get(channel) ?? 0) + 1);
    const trackKey = channel + "\u0000" + event.title;
    trackKeys.add(trackKey);
    trackCounts.set(event.title, (trackCounts.get(event.title) ?? 0) + 1);
  }, (bytesRead) => onProgress?.(bytesRead, file.size, totalRecords));

  const channelWeights = [...channelCounts.values()];
  const diagnostics: ImportDiagnostics = {
    totalRecords,
    acceptedRecords: musicEvents + youtubeEvents - excludedCommunityPosts,
    excludedCommunityPosts,
    missingTimestamp,
    missingTitle,
    unknownSource,
  };
  const dailyActivity: DailyCount[] = [...dayCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  return {
    totalRecords,
    musicEvents,
    youtubeEvents,
    uniqueVideos: videoIds.size,
    uniqueTracks: trackKeys.size,
    uniqueChannels: channels.size,
    firstEvent: Number.isFinite(minTime) ? new Date(minTime).toISOString() : null,
    lastEvent: Number.isFinite(maxTime) ? new Date(maxTime).toISOString() : null,
    topChannels: topItems(channelCounts),
    topTracks: topItems(trackCounts),
    dailyActivity,
    shannonEntropy: shannonEntropy(channelWeights),
    simpsonConcentration: simpsonConcentration(channelWeights),
    diagnostics,
  };
}
