// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildForecast, canonicalTrackKey } from "./recommendation";
import type { MusicEvent } from "../types/analysis";

const DAY = 86_400_000;
function event(track: string, day: number, index = 0): MusicEvent {
  const timestampMs = Date.UTC(2025, 0, 1) + day * DAY + index * 60_000;
  const date = new Date(timestampMs);
  return {
    track, artist: "Test Artist", timestamp: date.toISOString(), timestampMs,
    videoId: track.toLowerCase().replaceAll(" ", "-"), url: null,
    hour: 18, weekday: date.getUTCDay(),
    dayKey: date.toISOString().slice(0, 10),
  };
}

describe("recommendation model", () => {
  it("uses canonical artist/title identity rather than alternate video IDs", () => {
    const first = event("Song (Official Audio)", 1);
    const second = { ...event("Song", 2), videoId: "alternate-upload" };
    expect(canonicalTrackKey(first)).toBe(canonicalTrackKey(second));
  });

  it("holds the latest 24 hours out of the candidate score", () => {
    const history: MusicEvent[] = [];
    for (let day = 0; day < 45; day += 1) {
      history.push(event("Evergreen", day));
      if (day > 35) history.push(event("Momentum", day, 1));
    }
    history.push(event("Brand New", 45));
    const result = buildForecast(history);
    expect(result).not.toBeNull();
    expect(result?.top.some(row => row.track.track === "Brand New")).toBe(false);
    expect(result?.top.some(row => row.track.track === "Momentum")).toBe(true);
  });

  it("runs chronological holdout folds and reports simple baselines", () => {
    const history: MusicEvent[] = [];
    for (let day = 0; day < 100; day += 1) {
      history.push(event(day % 5 === 0 ? "Rotating Hit" : "Catalogue Track", day));
      if (day >= 80) history.push(event("Late Momentum", day, 1));
    }
    const result = buildForecast(history);
    expect(result?.backtest).not.toBeNull();
    expect(result?.backtest?.folds).toBeGreaterThan(0);
    expect(result?.backtest?.testedDays).toBe(result?.backtest?.folds * 7);
    expect(result?.backtest?.modelHitRate).toBeGreaterThanOrEqual(0);
    expect(result?.backtest?.modelHitRate).toBeLessThanOrEqual(1);
    expect(result?.backtest?.recentBaselineHitRate).toBeGreaterThanOrEqual(0);
    expect(result?.backtest?.lifetimeBaselineHitRate).toBeGreaterThanOrEqual(0);
  });

  it("returns no forecast for an empty event set", () => {
    expect(buildForecast([])).toBeNull();
  });
});
