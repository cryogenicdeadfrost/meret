import type { MusicEvent, RecentTrack } from "../types/analysis";

const DAY = 86_400_000;
const HORIZON = 7 * DAY;
const EMBARGO = DAY;

export interface ForecastTrack {
  readonly key: string;
  readonly track: RecentTrack;
  readonly score: number;
  readonly counts: { readonly d7: number; readonly d30: number; readonly d90: number; readonly lifetime: number };
  readonly lastSeenMs: number;
  readonly comebackGapMs: number | null;
}

export interface ForecastBacktest {
  readonly folds: number;
  readonly modelHitRate: number;
  readonly recentBaselineHitRate: number;
  readonly lifetimeBaselineHitRate: number;
  readonly modelNdcg: number;
  readonly testedDays: number;
}

export interface ForecastResult {
  readonly anchorMs: number;
  readonly top: readonly ForecastTrack[];
  readonly goat: readonly ForecastTrack[];
  readonly comeback: readonly ForecastTrack[];
  readonly dailyPulse: readonly { readonly date: string; readonly count: number }[];
  readonly backtest: ForecastBacktest | null;
}

export function canonicalTrackKey(event: Pick<MusicEvent, "artist" | "track">): string {
  const artist = (event.artist ?? "unknown").normalize("NFKC").toLocaleLowerCase().trim();
  const title = event.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return `${artist}\u0000${title}`;
}

function scoreTracks(history: readonly MusicEvent[], anchorMs: number): ForecastTrack[] {
  const cut7 = anchorMs - 7 * DAY, cut30 = anchorMs - 30 * DAY, cut90 = anchorMs - 90 * DAY;
  const map = new Map<string, { track: RecentTrack; d7: number; d30: number; d90: number; lifetime: number; lastSeenMs: number; previousSeenMs: number | null }>();
  for (const event of history) {
    const key = canonicalTrackKey(event);
    const item = map.get(key) ?? { track: event, d7: 0, d30: 0, d90: 0, lifetime: 0, lastSeenMs: 0, previousSeenMs: null };
    item.lifetime += 1;
    if (event.timestampMs >= cut90) item.d90 += 1;
    if (event.timestampMs >= cut30) item.d30 += 1;
    if (event.timestampMs >= cut7) item.d7 += 1;
    if (event.timestampMs > item.lastSeenMs) {
      item.previousSeenMs = item.lastSeenMs || null;
      item.lastSeenMs = event.timestampMs;
      item.track = event;
    }
    map.set(key, item);
  }
  const rows = [...map.entries()];
  const max = {
    d7: Math.max(1, ...rows.map(([, v]) => v.d7)),
    d30: Math.max(1, ...rows.map(([, v]) => v.d30)),
    d90: Math.max(1, ...rows.map(([, v]) => v.d90)),
    lifetime: Math.max(1, ...rows.map(([, v]) => v.lifetime)),
  };
  return rows.map(([key, value]) => {
    const normalized = (count: number, ceiling: number) => Math.log1p(count) / Math.log1p(ceiling);
    const ageDays = Math.max(0, (anchorMs - value.lastSeenMs) / DAY);
    const recency = Math.exp(-ageDays / 21);
    const score = 100 * (
      0.34 * normalized(value.d7, max.d7) +
      0.28 * normalized(value.d30, max.d30) +
      0.20 * normalized(value.d90, max.d90) +
      0.10 * normalized(value.lifetime, max.lifetime) +
      0.08 * recency
    );
    const comebackGapMs = value.previousSeenMs === null ? null : value.lastSeenMs - value.previousSeenMs;
    return {
      key, track: { ...value.track, timestamp: value.track.timestamp }, score,
      counts: { d7: value.d7, d30: value.d30, d90: value.d90, lifetime: value.lifetime },
      lastSeenMs: value.lastSeenMs, comebackGapMs,
    };
  }).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

function ndcgAtK(ranked: readonly string[], relevance: ReadonlyMap<string, number>, k: number): number {
  const dcg = ranked.slice(0, k).reduce((sum, key, index) => sum + ((relevance.get(key) ?? 0) / Math.log2(index + 2)), 0);
  const ideal = [...relevance.values()].sort((a, b) => b - a).slice(0, k)
    .reduce((sum, value, index) => sum + value / Math.log2(index + 2), 0);
  return ideal ? dcg / ideal : 0;
}

function backtest(events: readonly MusicEvent[], latestMs: number): ForecastBacktest | null {
  const earliest = events[0]?.timestampMs ?? latestMs;
  const firstOrigin = earliest + 30 * DAY;
  const lastOrigin = latestMs - HORIZON;
  if (lastOrigin <= firstOrigin) return null;
  const allOrigins: number[] = [];
  for (let origin = firstOrigin; origin <= lastOrigin; origin += 7 * DAY) allOrigins.push(origin);
  const origins = allOrigins.length <= 12 ? allOrigins : Array.from({ length: 12 }, (_, i) =>
    allOrigins[Math.round(i * (allOrigins.length - 1) / 11)] ?? firstOrigin);
  let modelHits = 0, recentHits = 0, lifetimeHits = 0, modelNdcg = 0, testedDays = 0, folds = 0;
  for (const origin of origins) {
    const train = events.filter(event => event.timestampMs < origin - EMBARGO);
    const holdout = events.filter(event => event.timestampMs >= origin && event.timestampMs < origin + HORIZON);
    if (!train.length || !holdout.length) continue;
    const actual = new Map<string, number>();
    for (const event of holdout) {
      const key = canonicalTrackKey(event);
      actual.set(key, (actual.get(key) ?? 0) + 1);
    }
    const model = scoreTracks(train, origin);
    const recent = [...scoreTracks(train, origin)].sort((a, b) => b.counts.d7 - a.counts.d7 || a.key.localeCompare(b.key));
    const lifetime = [...scoreTracks(train, origin)].sort((a, b) => b.counts.lifetime - a.counts.lifetime || a.key.localeCompare(b.key));
    const topModel = model.slice(0, 10).map(x => x.key);
    const topRecent = recent.slice(0, 10).map(x => x.key);
    const topLifetime = lifetime.slice(0, 10).map(x => x.key);
    const actualKeys = new Set(actual.keys());
    modelHits += topModel.filter(key => actualKeys.has(key)).length / Math.max(1, actualKeys.size);
    recentHits += topRecent.filter(key => actualKeys.has(key)).length / Math.max(1, actualKeys.size);
    lifetimeHits += topLifetime.filter(key => actualKeys.has(key)).length / Math.max(1, actualKeys.size);
    modelNdcg += ndcgAtK(topModel, actual, 10);
    testedDays += 7;
    folds += 1;
  }
  return folds ? {
    folds, modelHitRate: modelHits / folds, recentBaselineHitRate: recentHits / folds,
    lifetimeBaselineHitRate: lifetimeHits / folds, modelNdcg: modelNdcg / folds, testedDays,
  } : null;
}

export function buildForecast(events: readonly MusicEvent[]): ForecastResult | null {
  if (!events.length) return null;
  const sorted = [...events].sort((a, b) => a.timestampMs - b.timestampMs);
  const latestMs = sorted[sorted.length - 1]?.timestampMs;
  if (latestMs === undefined) return null;
  const anchorMs = latestMs;
  const history = sorted.filter(event => event.timestampMs < anchorMs - EMBARGO);
  const scored = scoreTracks(history, anchorMs);
  const pulseEvents = sorted.filter(event => event.timestampMs >= anchorMs - DAY);
  const dailyPulse = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(anchorMs - (6 - index) * DAY).toLocaleDateString("en-CA");
    return { date, count: sorted.filter(event => event.dayKey === date).length };
  });
  const comeback = scored.filter(row => row.comebackGapMs !== null && row.comebackGapMs >= 14 * DAY && row.lastSeenMs >= anchorMs - 7 * DAY)
    .sort((a, b) => (b.comebackGapMs ?? 0) - (a.comebackGapMs ?? 0)).slice(0, 5);
  const goat = [...scored].sort((a, b) => b.counts.lifetime - a.counts.lifetime || a.key.localeCompare(b.key)).slice(0, 5);
  return {
    anchorMs, top: scored.slice(0, 10), goat, comeback, dailyPulse,
    backtest: backtest(sorted, latestMs),
  };
}
