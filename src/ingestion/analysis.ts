import { normalizeRecord, isInScope } from "./classify";
import type { ImportDiagnostics, ImportScope, NormalizedEvent, TakeoutRecord } from "../types/takeout";
import type {
  ArtistProfile, ArtistTrack, DailyCount, ImportSummary, MusicAnalysis, MusicEvent,
  PatternCluster, RankedItem, RecentTrack, TrackPair, TrackReturn, YoutubeAnalysis,
} from "../types/analysis";
import { readJsonArray } from "./stream-json-array";

export type AnalysisProgress = (bytesRead: number, totalBytes: number, records: number) => void;

interface MutableDataset {
  events: number;
  missingTimestamp: number;
  missingTitle: number;
  dayCounts: Map<string, number>;
  videoIds: Set<string>;
  channelCounts: Map<string, number>;
  titleCounts: Map<string, number>;
}

interface MutableAnalysis {
  totalRecords: number;
  excludedCommunityPosts: number;
  missingTimestamp: number;
  missingTitle: number;
  unknownSource: number;
  music: MutableDataset;
  youtube: MutableDataset;
  musicTracks: Map<string, MusicEvent[]>;
  musicTrackCounts: Map<string, { title: string; count: number }>;
  topicArtists: Map<string, number>;
  nonTopicChannelEvents: number;
  timeline: MusicEvent[];
}

function createDataset(): MutableDataset {
  return {
    events: 0, missingTimestamp: 0, missingTitle: 0,
    dayCounts: new Map(), videoIds: new Set(), channelCounts: new Map(), titleCounts: new Map(),
  };
}

function createAnalysis(): MutableAnalysis {
  return {
    totalRecords: 0, excludedCommunityPosts: 0, missingTimestamp: 0, missingTitle: 0, unknownSource: 0,
    music: createDataset(), youtube: createDataset(), musicTracks: new Map(), musicTrackCounts: new Map(),
    topicArtists: new Map(), nonTopicChannelEvents: 0, timeline: [],
  };
}

function cleanMusicTitle(value: string, artist: string | null): string {
  let title = value.replace(/^(Watched|Viewed)\s+/i, "");
  title = title
    .replace(/\s*[\[(［【]\s*[^)\]］】]*(?:official\s+)?(?:music\s+)?(?:lyric\s+)?video[^)\]］】]*[)\]］】].*$/i, " ")
    .replace(/\s*[-|]\s*(?:official\s+)?(?:music\s+)?(?:lyric\s+)?video(?:\s*\|.*)?$/i, "")
    .replace(/\s*[\[(［【]\s*(?:official\s+)?(?:audio|lyrics?|lyric\s+video|visualizer)[^)\]］】]*[)\]］】]/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s|:-]+|[\s|:-]+$/g, "")
    .trim();
  if (artist && title.toLocaleLowerCase().startsWith(artist.toLocaleLowerCase())) {
    const remainder = title.slice(artist.length);
    if (/^\s*(?:,\s*[^|–-]+)?\s*[-–|:]\s*/.test(remainder)) {
      title = remainder.replace(/^\s*(?:,\s*[^|–-]+)?\s*[-–|:]\s*/, "");
    }
  }
  return title.trim();
}

function addDaily(dataset: MutableDataset, timestampMs: number): void {
  const date = new Date(timestampMs).toLocaleDateString("en-CA");
  dataset.dayCounts.set(date, (dataset.dayCounts.get(date) ?? 0) + 1);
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

function topItems(counts: Map<string, number>, limit = 12): RankedItem[] {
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

function trackIdentity(videoId: string | null, artist: string | null, title: string): string {
  return videoId ?? `${artist ?? "unknown-artist"}\u0000${title.toLocaleLowerCase()}`;
}

function recentTrack(item: MusicEvent): RecentTrack {
  return { track: item.track, artist: item.artist, timestamp: item.timestamp, videoId: item.videoId, url: item.url };
}

function collectMusic(event: NormalizedEvent, rawTitle: string, stats: MutableAnalysis): void {
  addDatasetEvent(event, stats.music);
  const artist = topicArtist(event.rawChannel);
  if (artist) stats.topicArtists.set(artist, (stats.topicArtists.get(artist) ?? 0) + 1);
  else if (event.rawChannel) stats.nonTopicChannelEvents += 1;
  if (!event.title || event.timestampMs === null) {
    if (event.title) {
      const title = cleanMusicTitle(event.title, artist);
      const identity = trackIdentity(event.videoId, artist, title);
      const current = stats.musicTrackCounts.get(identity);
      stats.musicTrackCounts.set(identity, { title, count: (current?.count ?? 0) + 1 });
    }
    return;
  }
  const title = cleanMusicTitle(event.title, artist);
  if (!title) return;
  const date = new Date(event.timestampMs);
  const timestamp = date.toISOString();
  const item: MusicEvent = {
    track: title,
    artist,
    timestamp,
    timestampMs: event.timestampMs,
    videoId: event.videoId,
    url: event.videoId ? `https://music.youtube.com/watch?v=${encodeURIComponent(event.videoId)}` : null,
    hour: date.getHours(),
    weekday: date.getDay(),
    dayKey: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
  };
  stats.timeline.push(item);
  const identity = trackIdentity(event.videoId, artist, title);
  const current = stats.musicTrackCounts.get(identity);
  stats.musicTrackCounts.set(identity, { title, count: (current?.count ?? 0) + 1 });
  const observations = stats.musicTracks.get(identity) ?? [];
  observations.push(item);
  stats.musicTracks.set(identity, observations);
  void rawTitle;
}

function collectYoutube(event: NormalizedEvent, stats: MutableAnalysis): void {
  addDatasetEvent(event, stats.youtube);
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

function returnIntervals(tracks: Map<string, MusicEvent[]>): TrackReturn[] {
  const returns: TrackReturn[] = [];
  for (const observations of tracks.values()) {
    if (observations.length < 2) continue;
    observations.sort((a, b) => a.timestampMs - b.timestampMs);
    for (let i = 1; i < observations.length; i += 1) {
      const previous = observations[i - 1];
      const current = observations[i];
      if (!previous || !current) continue;
      returns.push({
        track: current.track, artist: current.artist ?? previous.artist, videoId: current.videoId,
        gapMs: current.timestampMs - previous.timestampMs, from: previous.timestamp, to: current.timestamp, repeatNumber: i,
      });
    }
  }
  return returns;
}

function pearson(x: number[], y: number[]): number | null {
  if (x.length < 2 || x.length !== y.length) return null;
  const meanX = x.reduce((a, b) => a + b, 0) / x.length;
  const meanY = y.reduce((a, b) => a + b, 0) / y.length;
  let numerator = 0, sumX = 0, sumY = 0;
  for (let i = 0; i < x.length; i += 1) {
    const dx = (x[i] ?? 0) - meanX;
    const dy = (y[i] ?? 0) - meanY;
    numerator += dx * dy; sumX += dx * dx; sumY += dy * dy;
  }
  const denominator = Math.sqrt(sumX * sumY);
  return denominator ? numerator / denominator : null;
}

function buildArtistProfiles(timeline: MusicEvent[]): ArtistProfile[] {
  const artists = new Map<string, { events: MusicEvent[]; tracks: Map<string, MusicEvent[]>; hourlyActivity: number[] }>();
  for (const event of timeline) {
    if (!event.artist) continue;
    const profile = artists.get(event.artist) ?? { events: [], tracks: new Map<string, MusicEvent[]>(), hourlyActivity: Array.from({ length: 24 }, () => 0) };
    profile.events.push(event);
    profile.hourlyActivity[event.hour] = (profile.hourlyActivity[event.hour] ?? 0) + 1;
    const key = `${event.artist.toLocaleLowerCase()}\u0000${event.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
    const tracks = profile.tracks.get(key) ?? [];
    tracks.push(event);
    profile.tracks.set(key, tracks);
    artists.set(event.artist, profile);
  }
  return [...artists.entries()].map(([name, profile]) => {
    const tracks: ArtistTrack[] = [...profile.tracks.entries()].map(([key, observations]) => {
      const first = observations[0];
      const last = observations[observations.length - 1];
      return {
        key, title: first?.track ?? "Unknown track", videoId: first?.videoId ?? null, url: first?.url ?? null,
        count: observations.length, firstHeard: first?.timestamp ?? "", lastHeard: last?.timestamp ?? "",
      };
    }).sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
    const hourlyActivity = profile.hourlyActivity;
    return {
      name, events: profile.events.length, uniqueTracks: tracks.length,
      mostPlayed: tracks[0] ?? null, tracks, hourlyActivity,
    };
  }).sort((a, b) => b.uniqueTracks - a.uniqueTracks || b.events - a.events || a.name.localeCompare(b.name));
}

function buildTransitions(timeline: MusicEvent[]): { transitions: TrackPair[]; playlists: TrackPair[] } {
  const transitions = new Map<string, { first: MusicEvent; second: MusicEvent; gaps: number[]; sameHour: number }>();
  const cooccurrence = new Map<string, { first: MusicEvent; second: MusicEvent; gaps: number[]; sameHour: number }>();
  const addPair = (map: typeof transitions, first: MusicEvent, second: MusicEvent) => {
    const firstKey = trackIdentity(first.videoId, first.artist, first.track);
    const secondKey = trackIdentity(second.videoId, second.artist, second.track);
    const key = `${firstKey}\u0001${secondKey}`;
    const current = map.get(key) ?? { first, second, gaps: [], sameHour: 0 };
    current.gaps.push(second.timestampMs - first.timestampMs);
    if (first.hour === second.hour) current.sameHour += 1;
    map.set(key, current);
  };
  for (let i = 1; i < timeline.length; i += 1) {
    const previous = timeline[i - 1];
    const current = timeline[i];
    if (!previous || !current || previous.dayKey !== current.dayKey) continue;
    const gap = current.timestampMs - previous.timestampMs;
    if (gap < 0 || gap > 90 * 60_000) continue;
    addPair(transitions, previous, current);
  }
  let start = 0;
  while (start < timeline.length) {
    const first = timeline[start];
    if (!first) { start += 1; continue; }
    let end = start + 1;
    while (end < timeline.length) {
      const prev = timeline[end - 1];
      const next = timeline[end];
      if (!prev || !next || prev.dayKey !== next.dayKey || next.timestampMs - prev.timestampMs > 90 * 60_000) break;
      end += 1;
    }
    const session = timeline.slice(start, end);
    const unique = new Map<string, MusicEvent>();
    for (const item of session) unique.set(trackIdentity(item.videoId, item.artist, item.track), item);
    const items = [...unique.values()].slice(0, 20);
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        const a = items[i], b = items[j];
        if (a && b) addPair(cooccurrence, a, b);
      }
    }
    start = end;
  }
  const toPair = (item: { first: MusicEvent; second: MusicEvent; gaps: number[]; sameHour: number }): TrackPair => ({
    first: recentTrack(item.first), second: recentTrack(item.second), count: item.gaps.length,
    medianGapMs: median([...item.gaps]) ?? 0, sameHourCount: item.sameHour,
  });
  return {
    transitions: [...transitions.values()].map(toPair).sort((a, b) => b.count - a.count).slice(0, 30),
    playlists: [...cooccurrence.values()].map(toPair).sort((a, b) => b.count - a.count).slice(0, 40),
  };
}

function buildPatternClusters(timeline: MusicEvent[]): PatternCluster[] {
  const byDay = new Map<string, number[]>();
  for (const event of timeline) {
    const vector = byDay.get(event.dayKey) ?? Array.from({ length: 24 }, () => 0);
    vector[event.hour] = (vector[event.hour] ?? 0) + 1;
    byDay.set(event.dayKey, vector);
  }
  const days = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (days.length < 3) return [];
  const normalized = days.map(([date, vector]) => {
    const total = vector.reduce((a, b) => a + b, 0) || 1;
    return { date, vector: vector.map((value) => value / total), events: vector.reduce((a, b) => a + b, 0) };
  });
  const k = 3;
  const centers = [0, Math.floor((normalized.length - 1) / 2), normalized.length - 1]
    .map((index) => [...(normalized[index]?.vector ?? Array.from({ length: 24 }, () => 0))]);
  const assignments = Array.from({ length: normalized.length }, () => 0);
  for (let iteration = 0; iteration < 16; iteration += 1) {
    normalized.forEach((day, index) => {
      let best = 0, bestDistance = Number.POSITIVE_INFINITY;
      centers.forEach((center, cluster) => {
        const distance = day.vector.reduce((sum, value, hour) => sum + (value - (center[hour] ?? 0)) ** 2, 0);
        if (distance < bestDistance) { bestDistance = distance; best = cluster; }
      });
      assignments[index] = best;
    });
    for (let cluster = 0; cluster < k; cluster += 1) {
      const members = normalized.filter((_, index) => assignments[index] === cluster);
      if (!members.length) continue;
      centers[cluster] = Array.from({ length: 24 }, (_, hour) =>
        members.reduce((sum, day) => sum + (day.vector[hour] ?? 0), 0) / members.length);
    }
  }
  return centers.map((center, id) => {
    const members = normalized.filter((_, index) => assignments[index] === id);
    const peakHour = center.indexOf(Math.max(...center));
    const label = peakHour < 6 ? "Overnight" : peakHour < 12 ? "Morning" : peakHour < 17 ? "Afternoon" : peakHour < 22 ? "Evening" : "Late night";
    return {
      id, label, days: members.length, events: members.reduce((sum, day) => sum + day.events, 0),
      peakHour, hourlyProfile: center,
    };
  }).filter((cluster) => cluster.days > 0).sort((a, b) => b.days - a.days);
}


const SESSION_BREAK_MS = 45 * 60_000;

function buildSessions(timeline: MusicEvent[]): import("../types/analysis").ListeningSession[] {
  if (!timeline.length) return [];
  const sorted = [...timeline].sort((a, b) => a.timestampMs - b.timestampMs);
  const sessions: import("../types/analysis").ListeningSession[] = [];
  let group: MusicEvent[] = [];
  const flush = () => {
    if (!group.length) return;
    const first = group[0], last = group[group.length - 1];
    if (!first || !last) return;
    const unique = new Map<string, MusicEvent>();
    for (const event of group) unique.set(trackIdentity(event.videoId, event.artist, event.track), event);
    sessions.push({
      id: `${first.timestamp}:${last.timestamp}:${group.length}`,
      dayKey: first.dayKey, start: first.timestamp, end: last.timestamp,
      startMs: first.timestampMs, endMs: last.timestampMs,
      observedSpanMs: Math.max(0, last.timestampMs - first.timestampMs),
      eventCount: group.length, uniqueTracks: unique.size,
      tracks: [...unique.values()].map(recentTrack),
      startHour: first.hour, endHour: last.hour,
    });
    group = [];
  };
  for (const event of sorted) {
    const previous = group[group.length - 1];
    if (previous && event.timestampMs - previous.timestampMs > SESSION_BREAK_MS) flush();
    group.push(event);
  }
  flush();
  return sessions;
}

function buildDayparts(timeline: MusicEvent[], sessions: import("../types/analysis").ListeningSession[]) {
  const ranges = [
    { label: "Night · 00–05", test: (h: number) => h < 6 },
    { label: "Morning · 06–11", test: (h: number) => h >= 6 && h < 12 },
    { label: "Afternoon · 12–17", test: (h: number) => h >= 12 && h < 18 },
    { label: "Evening · 18–23", test: (h: number) => h >= 18 },
  ];
  return ranges.map((range) => ({
    label: range.label,
    events: timeline.filter((event) => range.test(event.hour)).length,
    sessions: sessions.filter((session) => range.test(session.startHour)).length,
  }));
}

function buildMusicAnalysis(stats: MutableAnalysis): MusicAnalysis {
  const timeline = stats.timeline.sort((a, b) => a.timestampMs - b.timestampMs);
  const returns = returnIntervals(stats.musicTracks);
  const sessions = buildSessions(timeline);
  const returningCounts = new Map<string, number>();
  for (const item of stats.musicTrackCounts.values()) {
    if (item.count > 1) returningCounts.set(item.title, (returningCounts.get(item.title) ?? 0) + item.count);
  }
  const artistProfiles = buildArtistProfiles(timeline);
  const artistCounts = new Map(artistProfiles.map((artist) => [artist.name, artist.events]));
  const hourCounts = Array.from({ length: 24 }, () => 0);
  const weekdayHour = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const dayCounts = new Map<string, number>();
  const dayUnique = new Map<string, Set<string>>();
  for (const event of timeline) {
    hourCounts[event.hour] = (hourCounts[event.hour] ?? 0) + 1;
    const row = weekdayHour[event.weekday];
    if (row) row[event.hour] = (row[event.hour] ?? 0) + 1;
    dayCounts.set(event.dayKey, (dayCounts.get(event.dayKey) ?? 0) + 1);
    const unique = dayUnique.get(event.dayKey) ?? new Set<string>();
    unique.add(trackIdentity(event.videoId, event.artist, event.track));
    dayUnique.set(event.dayKey, unique);
  }
  const dailyEvents = [...dayCounts.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dailyUniqueCorrelation = pearson(dailyEvents.map(([, count]) => count), dailyEvents.map(([day]) => dayUnique.get(day)?.size ?? 0));
  const pairs = buildTransitions(timeline);
  const longestReturns = [...returns].sort((a, b) => b.gapMs - a.gapMs).slice(0, 40);
  const allObservations = [...timeline].reverse();
  const repeatEvents = [...stats.musicTrackCounts.values()].reduce((total, item) => total + (item.count > 1 ? item.count : 0), 0);
  return {
    events: stats.music.events,
    uniqueTracks: stats.musicTrackCounts.size,
    uniqueTopicArtists: artistProfiles.length,
    repeatRate: stats.music.events ? repeatEvents / stats.music.events : 0,
    medianReturnGapMs: median(returns.map((item) => item.gapMs)),
    lastHeard: allObservations[0] ? recentTrack(allObservations[0]) : null,
    longestReturn: longestReturns[0] ?? null,
    longestReturns,
    recentSequence: allObservations.slice(0, 80).reverse().map(recentTrack),
    topArtists: topItems(artistCounts, 40),
    topTracks: topItems(stats.music.titleCounts, 40),
    returningHits: topItems(returningCounts, 40),
    dailyActivity: dailyItems(stats.music.dayCounts),
    nonTopicChannelEvents: stats.nonTopicChannelEvents,
    timeline,
    artists: artistProfiles,
    hourlyActivity: hourCounts,
    weekdayHourActivity: weekdayHour,
    transitions: pairs.transitions,
    playlists: pairs.playlists,
    patternClusters: buildPatternClusters(timeline),
    dailyUniqueCorrelation,
    sessions,
    longestSession: [...sessions].sort((a, b) => b.observedSpanMs - a.observedSpanMs)[0] ?? null,
    medianSessionSpanMs: median(sessions.map((session) => session.observedSpanMs)),
    daypartActivity: buildDayparts(timeline, sessions),
    repeatIntervalsMs: returns.map((item) => item.gapMs),
    dateRange: { first: timeline[0]?.timestamp ?? null, last: timeline[timeline.length - 1]?.timestamp ?? null },
  };
}

function buildYoutubeAnalysis(stats: MutableAnalysis): YoutubeAnalysis {
  return {
    events: stats.youtube.events,
    uniqueVideos: stats.youtube.videoIds.size,
    uniqueChannels: stats.youtube.channelCounts.size,
    topChannels: topItems(stats.youtube.channelCounts, 40),
    topVideos: topItems(stats.youtube.titleCounts, 40),
    dailyActivity: dailyItems(stats.youtube.dayCounts),
  };
}

export async function analyseTakeout(file: File, scope: ImportScope, onProgress?: AnalysisProgress): Promise<ImportSummary> {
  const stats = createAnalysis();
  await readJsonArray<TakeoutRecord>(file, (record, eventIndex) => {
    stats.totalRecords += 1;
    const event = normalizeRecord(record, eventIndex);
    if (event.source === "unknown") { stats.unknownSource += 1; return; }
    if (!isInScope(event, scope)) return;
    if (event.isCommunityPost) { stats.excludedCommunityPosts += 1; return; }
    if (event.timestampMs === null) stats.missingTimestamp += 1;
    if (!event.title) stats.missingTitle += 1;
    if (event.source === "youtube-music") collectMusic(event, event.title ?? "", stats);
    else collectYoutube(event, stats);
  }, (bytesRead) => onProgress?.(bytesRead, file.size, stats.totalRecords));

  const diagnostics: ImportDiagnostics = {
    totalRecords: stats.totalRecords, acceptedRecords: stats.music.events + stats.youtube.events,
    excludedCommunityPosts: stats.excludedCommunityPosts, missingTimestamp: stats.missingTimestamp,
    missingTitle: stats.missingTitle, unknownSource: stats.unknownSource,
  };
  return { totalRecords: stats.totalRecords, music: buildMusicAnalysis(stats), youtube: buildYoutubeAnalysis(stats), diagnostics };
}
