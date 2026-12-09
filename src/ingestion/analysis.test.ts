// @vitest-environment node
import { describe, expect, it } from "vitest";
import { analyseTakeout } from "./analysis";

function asFile(content: string): File {
  return new File([content], "watch-history.json", { type: "application/json" });
}

describe("Takeout analysis", () => {
  it("counts repeated events without deduplicating the same video ID", async () => {
    const file = asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track A", titleUrl: "https://music.youtube.com/watch?v=same", subtitles: [{ name: "Artist - Topic" }], time: "2025-01-01T10:00:00Z" },
      { header: "YouTube Music", title: "Watched Track A", titleUrl: "https://music.youtube.com/watch?v=same", subtitles: [{ name: "Artist - Topic" }], time: "2025-01-02T10:00:00Z" },
      { header: "YouTube", title: "Watched Video B", titleUrl: "https://www.youtube.com/watch?v=other", time: "2025-01-02T11:00:00Z" },
      { header: "YouTube", title: "Viewed Community", titleUrl: "https://www.youtube.com/post/post-id", time: "2025-01-02T12:00:00Z" }
    ]));
    const result = await analyseTakeout(file, "all");
    expect(result.totalRecords).toBe(4);
    expect(result.musicEvents).toBe(2);
    expect(result.youtubeEvents).toBe(2);
    expect(result.uniqueVideos).toBe(2);
    expect(result.uniqueTracks).toBe(2);
    expect(result.diagnostics.excludedCommunityPosts).toBe(1);
    expect(result.dailyActivity).toHaveLength(2);
  });

  it("handles absent channel metadata and reports missing timestamps", async () => {
    const result = await analyseTakeout(asFile(JSON.stringify([
      { header: "YouTube Music", title: "Watched Track", time: "bad timestamp" },
      { header: "YouTube Music", title: "Watched Another Track" }
    ])), "youtube-music");
    expect(result.uniqueChannels).toBe(1);
    expect(result.diagnostics.missingTimestamp).toBe(2);
    expect(result.firstEvent).toBeNull();
  });

  it("rejects malformed or non-array exports", async () => {
    await expect(analyseTakeout(asFile('{"not":"an array"}'), "all")).rejects.toThrow();
    await expect(analyseTakeout(asFile('[{"header":"YouTube"}'), "all")).rejects.toThrow("incomplete");
  });
});
