// @vitest-environment node
import { describe, expect, it } from "vitest";
import { analyseTakeout } from "./analysis";

function asFile(content: string): File {
  return new File([content], "watch-history.json", { type: "application/json" });
}

describe("Takeout analysis", () => {
  it("keeps YouTube Music artists and ordinary YouTube channels in separate datasets", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track A", titleUrl: "https://music.youtube.com/watch?v=same", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-01T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Track A", titleUrl: "https://music.youtube.com/watch?v=same", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-02T10:00:00Z" },
      { header: "YouTube", title: "Watched Short B", titleUrl: "https://www.youtube.com/watch?v=other", subtitles: [{ name: "Shorts Channel" }], time: "2025-01-02T11:00:00Z" },
      { header: "YouTube", title: "Viewed Community", titleUrl: "https://www.youtube.com/post/post-id", time: "2025-01-02T12:00:00Z" }
    ])), "all");
    expect(result.totalRecords).toBe(4);
    expect(result.music.events).toBe(2);
    expect(result.youtube.events).toBe(1);
    expect(result.music.uniqueTracks).toBe(1);
    expect(result.music.topArtists).toEqual([{ name: "Artist A", count: 2 }]);
    expect(result.music.returningHits).toEqual([{ name: "Track A", count: 2 }]);
    expect(result.music.longestReturn?.gapMs).toBe(86_400_000);
    expect(result.youtube.topChannels).toEqual([{ name: "Shorts Channel", count: 1 }]);
    expect(result.diagnostics.excludedCommunityPosts).toBe(1);
  });

  it("reports the most recent track and preserves chronological return intervals", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track", titleUrl: "https://music.youtube.com/watch?v=a", subtitles: [{ name: "Artist - Topic" }], time: "2025-01-04T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Other", titleUrl: "https://music.youtube.com/watch?v=b", subtitles: [{ name: "Other - Topic" }], time: "2025-01-03T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Track", titleUrl: "https://music.youtube.com/watch?v=a", subtitles: [{ name: "Artist - Topic" }], time: "2025-01-01T10:00:00Z" }
    ])), "youtube-music");
    expect(result.music.lastHeard?.track).toBe("Track");
    expect(result.music.longestReturn?.gapMs).toBe(3 * 86_400_000);
    expect(result.music.recentSequence.map((item) => item.track)).toEqual(["Track", "Other", "Track"]);
    expect(result.youtube.events).toBe(0);
  });

  it("handles absent channel metadata and reports missing timestamps", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track", time: "bad timestamp" },
      { header: "YouTube Music", title: "Watched Another Track" }
    ])), "youtube-music");
    expect(result.music.uniqueTracks).toBe(2);
    expect(result.diagnostics.missingTimestamp).toBe(2);
    expect(result.music.lastHeard).toBeNull();
  });

  it("counts repeated observations even when one timestamp is missing", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track", titleUrl: "https://music.youtube.com/watch?v=repeat", time: "2025-01-01T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Track", titleUrl: "https://music.youtube.com/watch?v=repeat", time: "invalid" }
    ])), "youtube-music");
    expect(result.music.uniqueTracks).toBe(1);
    expect(result.music.repeatRate).toBe(1);
    expect(result.music.returningHits).toEqual([{ name: "Track", count: 2 }]);
    expect(result.music.longestReturn).toBeNull();
  });

  it("rejects malformed or non-array exports", async () => {
    await expect(analyseTakeout(asFile('{"not":"an array"}'), "all")).rejects.toThrow();
    await expect(analyseTakeout(asFile('[{"header":"YouTube"}'), "all")).rejects.toThrow("incomplete");
  });
  it("builds artist catalogues, cleans video labels, and records ordered session pairs", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Alpha (Official Music Video)", titleUrl: "https://music.youtube.com/watch?v=alpha", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-01T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Alpha (Official Music Video)", titleUrl: "https://music.youtube.com/watch?v=alpha", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-01T10:25:00Z" },
      { header: "YouTube Music", title: "Watched Beta - Official Music Video", titleUrl: "https://music.youtube.com/watch?v=beta", subtitles: [{ name: "Artist B - Topic" }], time: "2025-01-01T10:40:00Z" },
      { header: "YouTube Music", title: "Watched Gamma", titleUrl: "https://music.youtube.com/watch?v=gamma", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-02T18:00:00Z" },
      { header: "YouTube Music", title: "Watched Delta", titleUrl: "https://music.youtube.com/watch?v=delta", subtitles: [{ name: "Artist A - Topic" }], time: "2025-01-03T18:00:00Z" }
    ])), "youtube-music");
    const artistA = result.music.artists.find((artist) => artist.name === "Artist A");
    expect(artistA?.uniqueTracks).toBe(3);
    expect(artistA?.events).toBe(4);
    expect(artistA?.mostPlayed?.title).toBe("Alpha");
    expect(artistA?.mostPlayed?.count).toBe(2);
    expect(result.music.transitions[0]?.first.track).toBe("Alpha");
    expect(result.music.transitions[0]?.second.track).toBe("Alpha");
    expect(result.music.playlists.length).toBeGreaterThan(0);
    expect(result.music.timeline[0]?.track).toBe("Alpha");
    expect(result.music.timeline[0]?.url).toBe("https://music.youtube.com/watch?v=alpha");
    expect(result.music.patternClusters.length).toBeGreaterThan(0);
  });

  it("keeps ordinary YouTube music-themed titles out of the music catalogue", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube", title: "Watched Official Music Video - Song", titleUrl: "https://www.youtube.com/watch?v=ordinary", subtitles: [{ name: "Label Channel" }], time: "2025-01-01T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Real Track", titleUrl: "https://music.youtube.com/watch?v=music", subtitles: [{ name: "Real Artist - Topic" }], time: "2025-01-01T10:00:00Z" }
    ])), "all");
    expect(result.music.events).toBe(1);
    expect(result.music.artists.map((artist) => artist.name)).toEqual(["Real Artist"]);
    expect(result.youtube.events).toBe(1);
  });


  it("segments timestamped events into inactivity-delimited sessions and exposes the longest observed span", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched First", titleUrl: "https://music.youtube.com/watch?v=one", time: "2025-01-01T08:00:00Z" },
      { header: "YouTube Music", title: "Watched Second", titleUrl: "https://music.youtube.com/watch?v=two", time: "2025-01-01T08:30:00Z" },
      { header: "YouTube Music", title: "Watched Third", titleUrl: "https://music.youtube.com/watch?v=three", time: "2025-01-01T09:00:00Z" },
      { header: "YouTube Music", title: "Watched Later", titleUrl: "https://music.youtube.com/watch?v=four", time: "2025-01-01T12:00:00Z" }
    ])), "youtube-music");
    expect(result.music.sessions).toHaveLength(2);
    expect(result.music.sessions[0]?.eventCount).toBe(3);
    expect(result.music.sessions[0]?.observedSpanMs).toBe(60 * 60_000);
    expect(result.music.longestSession?.eventCount).toBe(3);
    expect(result.music.daypartActivity.reduce((sum, item) => sum + item.sessions, 0)).toBe(2);
  });

});
