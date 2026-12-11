// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { publishYouTubePlaylist } from "./youtube-playlists";
import type { PlaylistCandidate } from "./playlist-builder";

function candidate(track: string, videoId: string | null): PlaylistCandidate {
  return {
    key: track,
    track: { track, artist: "Artist", timestamp: "2025-01-01T00:00:00Z", videoId, url: videoId ? `https://music.youtube.com/watch?v=${videoId}` : null },
    count: 1,
    latestMs: Date.UTC(2025, 0, 1),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("YouTube playlist publishing", () => {
  it("creates a private playlist and inserts each unique original video ID", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "PL123" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "item1" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "item2" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const progress: number[] = [];
    const result = await publishYouTubePlaylist("MERET Mix", "Built from history", [
      candidate("A", "videoA"), candidate("No ID", null), candidate("A duplicate", "videoA"), candidate("B", "videoB"),
    ], "token", (added) => progress.push(added));
    expect(result.playlistId).toBe("PL123");
    expect(result.playlistUrl).toContain("music.youtube.com/playlist?list=PL123");
    expect(result.added).toBe(2);
    expect(result.skippedWithoutVideoId).toBe(1);
    expect(result.skippedDuplicateVideoId).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const create = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
    expect(create.status.privacyStatus).toBe("private");
    const insert = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(insert.snippet.resourceId.videoId).toBe("videoA");
    expect(progress).toEqual([1, 2]);
  });

  it("does not create an empty playlist when no original IDs are available", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(publishYouTubePlaylist("Mix", "", [candidate("A", null)], "token"))
      .rejects.toThrow("original YouTube video ID");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns partial success details when an individual video cannot be added", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "PL123" }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "Video unavailable" } }), { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await publishYouTubePlaylist("Mix", "", [candidate("Unavailable", "gone")], "token");
    expect(result.added).toBe(0);
    expect(result.failed).toEqual([{ title: "Unavailable", reason: "Video unavailable" }]);
  });

  it("surfaces playlist creation errors without attempting item insertion", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      error: { errors: [{ reason: "quotaExceeded" }], message: "Quota exceeded" },
    }), { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(publishYouTubePlaylist("Mix", "", [candidate("A", "a")], "token"))
      .rejects.toThrow("quotaExceeded: Quota exceeded");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
