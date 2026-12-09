import { normalizeRecord, isInScope } from "./classify";
import type { ImportDiagnostics, ImportScope, NormalizedEvent, TakeoutRecord } from "../types/takeout";
import type { DailyCount, ImportSummary, RankedItem } from "../types/analysis";
import { readJsonArray } from "./stream-json-array";
import { shannonEntropy, simpsonConcentration } from "../engine/statistics/diversity";

export type AnalysisProgress = (bytesRead: number, totalBytes: number, records: number) => void;

interface MutableAnalysis {
  totalRecords: number;
  musicEvents: number;
  youtubeEvents: number;
  excludedCommunityPosts: number;
  missingTimestamp: number;
  missingTitle: number;
  unknownSource: number;
  minTime: number;
  maxTime: number;
  channelCounts: Map<string, number>;
  trackCounts: Map<string, number>;
  dayCounts: Map<string, number>;
  videoIds: Set<string>;
  trackKeys: Set<string>;
  channels: Set<string>;
}

function createAnalysis(): MutableAnalysis {
  return {
    totalRecords: 0, musicEvents: 0, youtubeEvents: 0, excludedCommunityPosts: 0,
    missingTimestamp: 0, missingTitle: 0, unknownSource: 0,
    minTime: Number.POSITIVE_INFINITY, maxTime: Number.NEGATIVE_INFINITY,
    channelCounts: new Map(), trackCounts: new Map(), dayCounts: new Map(),
    videoIds: new Set(), trackKeys: new Set(), channels: new Set(),
  };
}

function addAcceptedEvent(event: NormalizedEvent, stats: MutableAnalysis): void {
  if (event.isCommunityPost) {
    stats.excludedCommunityPosts += 1;
    return;
  }
  if (event.timestampMs === null) stats.missingTimestamp += 1;
  else {
    stats.minTime = Math.min(stats.minTime, event.timestampMs);
    stats.maxTime = Math.max(stats.maxTime, event.timestampMs);
    const date = new Date(event.timestampMs).toISOString().slice(0, 10);
    stats.dayCounts.set(date, (stats.dayCounts.get(date) ?? 0) + 1);
  }
  if (!event.title) {
    stats.missingTitle += 1;
    return;
  }
  if (event.videoId) stats.videoIds.add(event.videoId);
  const channel = event.rawChannel?.trim() || "Unknown channel";
  stats.channels.add(channel);
  stats.channelCounts.set(channel, (stats.channelCounts.get(channel) ?? 0) + 1);
  stats.trackKeys.add(`${channel}\u0000${event.title}`);
  stats.trackCounts.set(event.title, (stats.trackCounts.get(event.title) ?? 0) + 1);
}

function topItems(counts: Map<string, number>, limit = 8): RankedItem[] {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export async function analyseTakeout(file: File, scope: ImportScope, onProgress?: AnalysisProgress): Promise<ImportSummary> {
  const stats = createAnalysis();
  await readJsonArray<TakeoutRecord>(file, (record, eventIndex) => {
    stats.totalRecords += 1;
    const event = normalizeRecord(record, eventIndex);
    if (event.source === "unknown") {
      stats.unknownSource += 1;
      return;
    }
    if (!isInScope(event, scope)) return;
    if (event.source === "youtube-music") stats.musicEvents += 1;
    else stats.youtubeEvents += 1;
    addAcceptedEvent(event, stats);
  }, (bytesRead) => onProgress?.(bytesRead, file.size, stats.totalRecords));

  const diagnostics: ImportDiagnostics = {
    totalRecords: stats.totalRecords,
    acceptedRecords: stats.musicEvents + stats.youtubeEvents - stats.excludedCommunityPosts,
    excludedCommunityPosts: stats.excludedCommunityPosts,
    missingTimestamp: stats.missingTimestamp,
    missingTitle: stats.missingTitle,
    unknownSource: stats.unknownSource,
  };
  const dailyActivity: DailyCount[] = [...stats.dayCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
  const channelWeights = [...stats.channelCounts.values()];

  return {
    totalRecords: stats.totalRecords,
    musicEvents: stats.musicEvents,
    youtubeEvents: stats.youtubeEvents,
    uniqueVideos: stats.videoIds.size,
    uniqueTracks: stats.trackKeys.size,
    uniqueChannels: stats.channels.size,
    firstEvent: Number.isFinite(stats.minTime) ? new Date(stats.minTime).toISOString() : null,
    lastEvent: Number.isFinite(stats.maxTime) ? new Date(stats.maxTime).toISOString() : null,
    topChannels: topItems(stats.channelCounts),
    topTracks: topItems(stats.trackCounts),
    dailyActivity,
    shannonEntropy: shannonEntropy(channelWeights),
    simpsonConcentration: simpsonConcentration(channelWeights),
    diagnostics,
  };
}
