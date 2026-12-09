import { describe, expect, it } from "vitest";
import { isInScope, normalizeRecord } from "./classify";

describe("Takeout record normalization", () => {
  it("preserves repeated events as separate observations", () => {
    const record = {
      header: "YouTube Music",
      title: "Watched Example Track",
      titleUrl: "https://music.youtube.com/watch?v=abc123",
      time: "2026-01-02T03:04:05.000Z",
    };

    const first = normalizeRecord(record, 0);
    const second = normalizeRecord(record, 1);

    expect(first.videoId).toBe("abc123");
    expect(first.eventIndex).not.toBe(second.eventIndex);
  });

  it("does not fail when subtitles are missing", () => {
    const event = normalizeRecord({ header: "YouTube Music", title: "Watched Track" }, 0);

    expect(event.rawChannel).toBeNull();
    expect(event.source).toBe("youtube-music");
  });

  it("recognizes community posts without treating them as music tracks", () => {
    const event = normalizeRecord({
      header: "YouTube",
      title: "Viewed a post",
      titleUrl: "https://www.youtube.com/post/post123",
    }, 0);

    expect(event.isCommunityPost).toBe(true);
    expect(isInScope(event, "youtube-music")).toBe(false);
  });

  it("tolerates malformed URLs and timestamps", () => {
    const event = normalizeRecord({
      header: "YouTube Music",
      title: "Watched Track",
      titleUrl: "not a URL",
      time: "today-ish",
    }, 0);

    expect(event.videoId).toBeNull();
    expect(event.isCommunityPost).toBe(false);
    expect(event.timestampMs).toBeNull();
  });

  it("keeps URL-only titles unavailable rather than inventing a title", () => {
    const event = normalizeRecord({
      header: "YouTube Music",
      title: "Watched https://www.youtube.com/watch?v=deleted",
    }, 0);

    expect(event.title).toBeNull();
  });
});
