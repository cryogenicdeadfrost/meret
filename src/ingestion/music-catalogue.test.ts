// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { findStoreMetadata, storeSearchLinks } from "./music-catalogue";

describe("music catalogue enrichment", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("builds safe provider search URLs without requiring an API", () => {
    const links = storeSearchLinks("Blue Monday", "New Order");
    expect(links.youtubeMusic).toContain("Blue%20Monday");
    expect(links.appleMusic).toContain("music.apple.com/search");
    expect(links.spotify).toContain("open.spotify.com/search");
    expect(links.deezer).toContain("deezer.com/search");
  });

  it("prefers an exact artist and title match and upgrades artwork resolution", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [
        { trackName: "Blue Monday", artistName: "Other Artist", artworkUrl100: "https://img.example/100x100bb.jpg" },
        { trackName: "Blue Monday", artistName: "New Order", collectionName: "Power, Corruption & Lies", artworkUrl100: "https://img.example/100x100bb.jpg", trackViewUrl: "https://music.apple.com/track/1", artistViewUrl: "https://music.apple.com/artist/1", collectionViewUrl: "https://music.apple.com/album/1", primaryGenreName: "Alternative", releaseDate: "1983-05-02T00:00:00Z" },
      ],
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await findStoreMetadata("Blue Monday", "New Order");
    expect(result?.artistName).toBe("New Order");
    expect(result?.match).toBe("artist-and-title");
    expect(result?.collectionName).toBe("Power, Corruption & Lies");
    expect(result?.artworkUrl).toBe("https://img.example/600x600bb.jpg");
    expect(result?.collectionUrl).toBe("https://music.apple.com/album/1");
  });

  it("does not guess when an identified artist has no exact match", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ trackName: "Blue Monday (Remix)", artistName: "New Order" }],
    }), { status: 200 })));
    await expect(findStoreMetadata("Blue Monday", "New Order")).resolves.toBeNull();
  });

  it("rejects insecure catalogue asset URLs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ trackName: "Song", artistName: "Artist", artworkUrl100: "http://img.example/cover.jpg" }],
    }), { status: 200 })));
    const result = await findStoreMetadata("Song", "Artist");
    expect(result?.artworkUrl).toBeNull();
  });

  it("surfaces API errors instead of silently treating them as missing artwork", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
    await expect(findStoreMetadata("Song", "Artist")).rejects.toThrow("503");
  });
});
