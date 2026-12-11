// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { MusicEvent, TrackPair } from "../types/analysis";
import { buildCustomPlaylist, playlistCsv, playlistM3u } from "./playlist-builder";

function event(track: string, day: number, artist = "Artist"): MusicEvent {
  const timestampMs = Date.UTC(2025, 0, 1) + day * 86_400_000;
  return { track, artist, timestamp: new Date(timestampMs).toISOString(), timestampMs, videoId: track, url: `https://music.youtube.com/watch?v=${encodeURIComponent(track)}`, hour: 12, weekday: 1, dayKey: new Date(timestampMs).toISOString().slice(0, 10) };
}

describe("custom playlist builder", () => {
  const events = [event("A", 1), event("B", 2, "Other"), event("A", 3), event("C", 4, "Third")];

  it("ranks by recency and recorded event frequency", () => {
    expect(buildCustomPlaylist(events, "recent", 2).map(row => row.track.track)).toEqual(["C", "A"]);
    expect(buildCustomPlaylist(events, "repeats", 2).map(row => row.track.track)).toEqual(["A", "C"]);
  });

  it("prioritizes lower-frequency tracks and artist variety for discovery", () => {
    const rows = buildCustomPlaylist([...events, event("D", 5)], "discovery", 4);
    expect(rows[0]?.track.track).toBe("D");
    expect(new Set(rows.slice(0, 3).map(row => row.track.artist)).size).toBe(3);
  });

  it("follows observed directed transitions without repeating a track", () => {
    const pairs = [
      { first: event("A", 1), second: event("B", 2, "Other"), count: 4, medianGapMs: 1, sameHourCount: 0 },
      { first: event("B", 2, "Other"), second: event("C", 4, "Third"), count: 3, medianGapMs: 1, sameHourCount: 0 },
    ] satisfies TrackPair[];
    const rows = buildCustomPlaylist(events, "sequence", 4, pairs);
    expect(rows.map(row => row.track.track)).toEqual(["A", "B", "C"]);
  });

  it("exports valid M3U and escaped CSV rows", () => {
    const rows = buildCustomPlaylist([event('A, "quoted"', 1)], "recent", 10);
    expect(playlistM3u("My Mix", rows)).toContain("#EXTM3U");
    expect(playlistM3u("My Mix", rows)).toContain("https://music.youtube.com/watch?v=A%2C%20%22quoted%22");
    expect(playlistCsv(rows)).toContain('"A, ""quoted"""');
  });

  it("handles empty histories and zero limits", () => {
    expect(buildCustomPlaylist([], "recent", 10)).toEqual([]);
    expect(buildCustomPlaylist(events, "recent", 0)).toEqual([]);
    expect(buildCustomPlaylist(events, "sequence", 10)).toEqual([]);
    expect(buildCustomPlaylist(events, "sequence", 0, [{ first: event("A", 1), second: event("B", 2), count: 1, medianGapMs: 1, sameHourCount: 0 }])).toEqual([]);
  });
});
