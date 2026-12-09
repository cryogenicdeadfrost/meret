import { normalizeRecord, isInScope } from "./classify";
import type { ImportDiagnostics, ImportScope, NormalizedEvent, TakeoutRecord } from "../types/takeout";
import type { DailyCount, ImportSummary, MusicAnalysis, RankedItem, RecentTrack, TrackReturn, YoutubeAnalysis } from "../types/analysis";
import { readJsonArray } from "./stream-json-array";

export type AnalysisProgress = (bytesRead: number, totalBytes: number, records: number) => void;

interface MutableDataset {
  events: number;
  missingTimestamp: number;
  missingTitle: number;
  minTime: number;
  maxTime: number;
  dayCounts: Map<string, number>;
  videoIds: Set<string>;
  channelCounts: Map<string, number>;
  titleCounts: Map<string, number>;
}

interface TrackObservation extends RecentTrack {
  readonly timestampMs: number;
}

interface MutableAnalysis {
  totalRecords: number;
  excludedCommunityPosts: number;
  missingTimestamp: number;
  missingTitle: number;
  unknownSource: number;
  music: MutableDataset;
  youtube: MutableDataset;
  musicTracks: Map<string, TrackObservation[]>;
  musicTrackKeys: Set<string>;
  musicTrackCounts: Map<string, { title: string; count: number }>;
  topicArtists: Map<string, number>;
  nonTopicChannelEvents: number;
}

function createDataset(): MutableDataset {
  return {
    events: 0, missingTimestamp: 0, missingTitle: 0,
    minTime: Number.POSITIVE_INFINITY, maxTime: Number.NEGATIVE_INFINITY,
    dayCounts: new Map(), videoIds: new Set(), channelCounts: new Map(), titleCounts: new Map(),
  };
}

function createAnalysis(): MutableAnalysis {
  return {
    totalRecords: 0, excludedCommunityPosts: 0, missingTimestamp: 0, missingTitle: 0, unknownSource: 0,
    music: createDataset(), youtube: createDataset(), musicTracks: new Map(), musicTrackKeys: new Set(), musicTrackCounts: new Map(),
    topicArtists: new Map(), nonTopicChannelEvents: 0,
  };
}

function addDaily(dataset: MutableDataset, timestampMs: number): void {
  const date = new Date(timestampMs).toISOString().slice(0, 10);
  dataset.dayCounts.set(date, (dataset.dayCounts.get(date) ?? 0) + 1);
  dataset.minTime = Math.min(dataset.minTime, timestampMs);
  dataset.maxTime = Math.max(dataset.maxTime, timestampMs);
}

function addDatasetEvent(event: NormalizedEvent, dataset: MutableDataset): void {
  dataset.events += 1;
  if (event.timestampMs === null) dataset.missingTimestamp += 1;
  else addDaily(dataset, event.timestampMs);
  if (!event.title) {
    dataset.missingTitle += 1;
    return;
  }
  if (event.videoId) dataset.videoIds.add(event.videoId);
  const channel = event.rawChannel?.trim();
  if (channel) dataset.channelCounts.set(channel, (dataset.channelCounts.get(channel) ?? 0) + 1);
  dataset.titleCounts.set(event.title, (dataset.titleCounts.get(event.title) ?? 0) + 1);
}

function topItems(counts: Map<string, number>, limit = 10): RankedItem[] {
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

function dailyItems(counts: Map<string, number>): DailyCount[] {
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, count]) => ({ date, count }));
}

function topicArtist(channel: string | null): string | null {
  if (!channel) return null;
  const match = channel.match(/^(.+?)\s+-\s+Topic$/i);
  return match?.[1]?.trim() || null;
}

function observation(event: NormalizedEvent, artist: string | null): TrackObservation | null {
  if (!event.title || event.timestampMs === null) return null;
  return {
    track: event.title,
    artist,
    timestamp: new Date(event.timestampMs).toISOString(),
    timestampMs: event.timestampMs,
    videoId: event.videoId,
  };
}

function collectMusic(event: NormalizedEvent, stats: MutableAnalysis): void {
  const dataset = stats.music;
  addDatasetEvent(event, dataset);
  const artist = topicArtist(event.rawChannel);
  if (event.title) {
    const identity = event.videoId ?? `${artist ?? "unknown-artist"}\\u0000${event.title}`;
    stats.musicTrackKeys.add(identity);
    const current = stats.musicTrackCounts.get(identity);
    stats.musicTrackCounts.set(identity, { title: event.title, count: (current?.count ?? 0) + 1 });
  }
  if (artist) stats.topicArtists.set(artist, (stats.topicArtists.get(artist) ?? 0) + 1);
  else if (event.rawChannel) stats.nonTopicChannelEvents += 1;
  const item = observation(event, artist);
  if (!item) return;
  const key = event.videoId ?? `${artist ?? "unknown-artist"}\u0000${event.title}`;
  const observations = stats.musicTracks.get(key) ?? [];
  observations.push(item);
  stats.musicTracks.set(key, observations);
}

function collectYoutube(event: NormalizedEvent, stats: MutableAnalysis): void {
  addDatasetEvent(event, stats.youtube);
}

function returnIntervals(tracks: Map<string, TrackObservation[]>): TrackReturn[] {
  const returns: TrackReturn[] = [];
  for (const observations of tracks.values()) {
    if (observations.length < 2) continue;
    observations.sort((a, b) => a.timestampMs - b.timestampMs);
    for (let i = 1; i < observations.length; i += 1) {
      const previous = observations[i - 1];
      const current = observations[i];
      if (!previous || !current) continue;
      returns.push({
        track: current.track,
        artist: current.artist ?? previous.artist,
        gapMs: current.timestampMs - previous.timestampMs,
        from: previous.timestamp,
        to: current.timestamp,
        repeatNumber: i,
      });
    }
  }
  return returns;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  const upper = values[middle];
  if (upper === undefined) return null;
  if (values.length % 2) return upper;
  const lower = values[middle - 1];
  return lower === undefined ? upper : (lower + upper) / 2;
}

function recentTrack(item: TrackObservation): RecentTrack {
  return { track: item.track, artist: item.artist, timestamp: item.timestamp, videoId: item.videoId };
}

function buildMusicAnalysis(stats: MutableAnalysis): MusicAnalysis {
  const returns = returnIntervals(stats.musicTracks);
  const returningCounts = new Map<string, number>();
  for (const item of stats.musicTrackCounts.values()) {
    if (item.count > 1) returningCounts.set(item.title, (returningCounts.get(item.title) ?? 0) + item.count);
  }
  const returningHits = topItems(returningCounts, 12);
  const allObservations = [...stats.musicTracks.values()].flat();
  allObservations.sort((a, b) => b.timestampMs - a.timestampMs);
  const repeatEvents = [...stats.musicTrackCounts.values()].reduce((total, item) => total + (item.count > 1 ? item.count : 0), 0);
  const artistCounts = stats.topicArtists;
  const longestReturns = [...returns].sort((a, b) => b.gapMs - a.gapMs).slice(0, 12);
  const latest = allObservations[0];
  return {
    events: stats.music.events,
    uniqueTracks: stats.musicTrackKeys.size,
    uniqueTopicArtists: artistCounts.size,
    repeatRate: stats.music.events ? repeatEvents / stats.music.events : 0,
    medianReturnGapMs: median(returns.map((item) => item.gapMs)),
    lastHeard: latest ? recentTrack(latest) : null,
    longestReturn: longestReturns[0] ?? null,
    longestReturns,
    recentSequence: allObservations.slice(0, 16).reverse().map(recentTrack),
    topArtists: topItems(artistCounts, 12),
    topTracks: topItems(stats.music.titleCounts, 12),
    returningHits,
    dailyActivity: dailyItems(stats.music.dayCounts),
    nonTopicChannelEvents: stats.nonTopicChannelEvents,
  };
}

function buildYoutubeAnalysis(stats: MutableAnalysis): YoutubeAnalysis {
  return {
    events: stats.youtube.events,
    uniqueVideos: stats.youtube.videoIds.size,
    uniqueChannels: stats.youtube.channelCounts.size,
    topChannels: topItems(stats.youtube.channelCounts, 12),
    topVideos: topItems(stats.youtube.titleCounts, 12),
    dailyActivity: dailyItems(stats.youtube.dayCounts),
  };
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
    if (event.isCommunityPost) {
      stats.excludedCommunityPosts += 1;
      return;
    }
    if (event.timestampMs === null) stats.missingTimestamp += 1;
    if (!event.title) stats.missingTitle += 1;
    if (event.source === "youtube-music") collectMusic(event, stats);
    else collectYoutube(event, stats);
  }, (bytesRead) => onProgress?.(bytesRead, file.size, stats.totalRecords));

  const diagnostics: ImportDiagnostics = {
    totalRecords: stats.totalRecords,
    acceptedRecords: stats.music.events + stats.youtube.events,
    excludedCommunityPosts: stats.excludedCommunityPosts,
    missingTimestamp: stats.missingTimestamp,
    missingTitle: stats.missingTitle,
    unknownSource: stats.unknownSource,
  };
  return {
    totalRecords: stats.totalRecords,
    music: buildMusicAnalysis(stats),
    youtube: buildYoutubeAnalysis(stats),
    diagnostics,
  };
}
