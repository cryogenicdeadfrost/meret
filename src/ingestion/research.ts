import type { MusicEvent } from "../types/analysis";

export interface ResearchTrack {
  readonly key: string;
  readonly title: string;
  readonly artist: string | null;
  readonly videoId: string | null;
  readonly url: string | null;
  readonly count: number;
  readonly activation: number;
  readonly lastSeenMs: number;
}
export interface ResearchTransition {
  readonly from: string;
  readonly to: string;
  readonly count: number;
  readonly medianGapMs: number;
}
export interface ResearchSnapshot {
  readonly events: number;
  readonly tracks: number;
  readonly artists: number;
  readonly latestMs: number | null;
  readonly recentTen: readonly MusicEvent[];\n  readonly recentTenUniqueTracks: number;\n  readonly recentTenRepeatEvents: number;
  readonly activationTop: readonly ResearchTrack[];
  readonly transitions: readonly ResearchTransition[];
  readonly returnGapsMs: readonly number[];
  readonly hourlyEntropy: number;
  readonly hourlyEntropyNormalized: number;
  readonly burstiness: number | null;
  readonly artistDriftJs: number | null;
  readonly artistDriftDays: number;
}

export function researchTrackKey(event: Pick<MusicEvent, "artist" | "track">): string {
  const artist = (event.artist ?? "unresolved").normalize("NFKC").toLocaleLowerCase().trim();
  const title = event.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return `${artist}\u0000${title}`;
}

function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] ?? 0 : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function entropy(probabilities: readonly number[]): number {
  return -probabilities.reduce((sum, p) => sum + (p > 0 ? p * Math.log(p) : 0), 0);
}

function jsDivergence(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  const keys = new Set([...a.keys(), ...b.keys()]);
  const sumA = [...a.values()].reduce((s, x) => s + x, 0);
  const sumB = [...b.values()].reduce((s, x) => s + x, 0);
  if (!sumA || !sumB || !keys.size) return 0;
  let divergence = 0;
  for (const key of keys) {
    const p = (a.get(key) ?? 0) / sumA, q = (b.get(key) ?? 0) / sumB, m = (p + q) / 2;
    if (p) divergence += 0.5 * p * Math.log(p / m);
    if (q) divergence += 0.5 * q * Math.log(q / m);
  }
  return divergence / Math.log(2);
}

export function buildResearchSnapshot(input: readonly MusicEvent[]): ResearchSnapshot {
  const events = [...input].sort((a, b) => a.timestampMs - b.timestampMs);
  const latestMs = events[events.length - 1]?.timestampMs ?? null;
  const tracks = new Map<string, { event: MusicEvent; count: number; activation: number; lastSeenMs: number }>();
  const artistCounts = new Set<string>();
  const hourly = Array.from({ length: 24 }, () => 0);
  const intervals = new Map<string, number[]>();
  const previous = new Map<string, number>();
  const gaps: number[] = [];
  const transitions = new Map<string, { from: string; to: string; gaps: number[] }>();

  for (const event of events) {
    const key = researchTrackKey(event);
    const ageDays = latestMs === null ? 0 : Math.max(0, (latestMs - event.timestampMs) / 86_400_000);
    const item = tracks.get(key) ?? { event, count: 0, activation: 0, lastSeenMs: event.timestampMs };
    item.count += 1;
    item.activation += 1 / Math.sqrt(1 + ageDays);
    if (event.timestampMs >= item.lastSeenMs) { item.event = event; item.lastSeenMs = event.timestampMs; }
    tracks.set(key, item);
    if (event.artist) artistCounts.add(event.artist);
    hourly[event.hour] = (hourly[event.hour] ?? 0) + 1;
    const prior = previous.get(key);
    if (prior !== undefined && event.timestampMs > prior) {
      const interval = event.timestampMs - prior;
      const list = intervals.get(key) ?? [];
      list.push(interval);
      intervals.set(key, list);
      gaps.push(interval);
    }
    previous.set(key, event.timestampMs);
  }

  for (let i = 1; i < events.length; i += 1) {
    const a = events[i - 1], b = events[i];
    if (!a || !b || a.dayKey !== b.dayKey) continue;
    const gap = b.timestampMs - a.timestampMs;
    if (gap < 0 || gap > 90 * 60_000) continue;
    const from = researchTrackKey(a), to = researchTrackKey(b), key = `${from}→${to}`;
    const edge = transitions.get(key) ?? { from: a.track, to: b.track, gaps: [] };
    edge.gaps.push(gap);
    transitions.set(key, edge);
  }

  const intervalsBetweenEvents = events.slice(1).map((event, index) => event.timestampMs - (events[index]?.timestampMs ?? event.timestampMs)).filter(gap => gap >= 0);
  const mean = intervalsBetweenEvents.length ? intervalsBetweenEvents.reduce((s, x) => s + x, 0) / intervalsBetweenEvents.length : 0;
  const variance = intervalsBetweenEvents.length ? intervalsBetweenEvents.reduce((s, x) => s + (x - mean) ** 2, 0) / intervalsBetweenEvents.length : 0;
  const sd = Math.sqrt(variance);
  const burstiness = mean + sd > 0 ? (sd - mean) / (sd + mean) : null;
  const totalHourly = hourly.reduce((s, x) => s + x, 0);
  const hourlyEntropy = entropy(hourly.map(x => totalHourly ? x / totalHourly : 0));
  const recentCounts = new Map<string, number>(), priorCounts = new Map<string, number>();
  const split = latestMs === null ? 0 : latestMs - 30 * 86_400_000;
  const lower = latestMs === null ? 0 : latestMs - 60 * 86_400_000;
  for (const event of events) {
    if (!event.artist) continue;
    if (event.timestampMs >= split) recentCounts.set(event.artist, (recentCounts.get(event.artist) ?? 0) + 1);
    else if (event.timestampMs >= lower) priorCounts.set(event.artist, (priorCounts.get(event.artist) ?? 0) + 1);
  }
  const hasBothWindows = events.some(e => e.timestampMs >= split) && events.some(e => e.timestampMs >= lower && e.timestampMs < split);
  const artistDriftJs = hasBothWindows ? jsDivergence(recentCounts, priorCounts) : null;
  const recentTen = events.slice(-10).reverse();\n  const recentTenUniqueTracks = new Set(recentTen.map(researchTrackKey)).size;\n  const activationTop = [...tracks.entries()].map(([key, value]) => ({
    key, title: value.event.track, artist: value.event.artist, videoId: value.event.videoId, url: value.event.url,
    count: value.count, activation: Math.log1p(value.activation), lastSeenMs: value.lastSeenMs,
  })).sort((a, b) => b.activation - a.activation).slice(0, 10);
  const topTransitions = [...transitions.values()].map(edge => ({
    from: edge.from, to: edge.to, count: edge.gaps.length, medianGapMs: median(edge.gaps),
  })).sort((a, b) => b.count - a.count).slice(0, 10);

  return {
    events: events.length, tracks: tracks.size, artists: artistCounts.size, latestMs,
    recentTen, recentTenUniqueTracks, recentTenRepeatEvents: recentTen.length - recentTenUniqueTracks, activationTop, transitions: topTransitions,
    returnGapsMs: gaps, hourlyEntropy, hourlyEntropyNormalized: hourlyEntropy / Math.log(24),
    burstiness, artistDriftJs, artistDriftDays: 30,
  };
}
