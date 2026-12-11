import type { MusicEvent, RecentTrack, TrackPair } from "../types/analysis";

export type PlaylistStrategy = "recent" | "repeats" | "discovery" | "sequence";

export interface PlaylistCandidate {
  readonly key: string;
  readonly track: RecentTrack;
  readonly count: number;
  readonly latestMs: number;
}

export function buildCustomPlaylist(
  events: readonly MusicEvent[],
  strategy: PlaylistStrategy,
  limit: number,
  transitions: readonly TrackPair[] = [],
): PlaylistCandidate[] {
  const catalogue = new Map<string, PlaylistCandidate>();
  for (const event of events) {
    const key = `${(event.artist ?? "").normalize("NFKC").toLocaleLowerCase()}\u0000${event.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
    const previous = catalogue.get(key);
    catalogue.set(key, {
      key,
      track: previous?.track ?? event,
      count: (previous?.count ?? 0) + 1,
      latestMs: Math.max(previous?.latestMs ?? 0, event.timestampMs),
    });
  }
  const rows = [...catalogue.values()];
  if (limit <= 0 || rows.length === 0) return [];
  if (strategy === "recent") rows.sort((a, b) => b.latestMs - a.latestMs || b.count - a.count);
  else if (strategy === "repeats") rows.sort((a, b) => b.count - a.count || b.latestMs - a.latestMs);
  else if (strategy === "discovery") {
    rows.sort((a, b) => a.count - b.count || b.latestMs - a.latestMs);
    const chosen: PlaylistCandidate[] = [];
    const remaining = [...rows];
    while (chosen.length < limit && remaining.length) {
      const nextIndex = remaining.findIndex((candidate) =>
        !candidate.track.artist || !chosen.some((item) => item.track.artist === candidate.track.artist)
      );
      const [next] = remaining.splice(nextIndex < 0 ? 0 : nextIndex, 1);
      if (next) chosen.push(next);
    }
    return chosen;
  } else {
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const edgeCounts = new Map<string, number>();
    for (const edge of transitions) {
      const from = canonicalKey(edge.first);
      const to = canonicalKey(edge.second);
      edgeCounts.set(`${from}\u0001${to}`, (edgeCounts.get(`${from}\u0001${to}`) ?? 0) + edge.count);
    }
    if (edgeCounts.size === 0) return [];
    const outgoing = new Map<string, number>();
    for (const [pair, count] of edgeCounts) {
      const separator = pair.indexOf("\u0001");
      if (separator < 0) continue;
      const from = pair.slice(0, separator);
      outgoing.set(from, (outgoing.get(from) ?? 0) + count);
    }
    const start = [...rows].sort((a, b) =>
      (outgoing.get(b.key) ?? 0) - (outgoing.get(a.key) ?? 0) || b.latestMs - a.latestMs
    )[0];
    if (!start) return [];
    const ordered = [start];
    const used = new Set([start.key]);
    while (ordered.length < limit) {
      const current = ordered[ordered.length - 1];
      if (!current) break;
      const next = [...edgeCounts.entries()]
        .filter(([pair]) => pair.startsWith(`${current.key}\u0001`))
        .map(([pair, count]) => ({ key: pair.slice(pair.indexOf("\u0001") + 1), count }))
        .filter((item) => !used.has(item.key) && byKey.has(item.key))
        .sort((a, b) => b.count - a.count)[0];
      if (!next) break;
      const candidate = byKey.get(next.key);
      if (!candidate) break;
      ordered.push(candidate);
      used.add(candidate.key);
    }
    return ordered;
  }
  return rows.slice(0, Math.max(0, limit));
}

function canonicalKey(track: RecentTrack): string {
  return `${(track.artist ?? "").normalize("NFKC").toLocaleLowerCase()}\u0000${track.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()}`;
}

export function playlistM3u(title: string, tracks: readonly PlaylistCandidate[]): string {
  const lines = ["#EXTM3U", `#PLAYLIST:${title.replace(/[\r\n]/g, " ")}`];
  for (const item of tracks) {
    const url = item.track.url ?? (item.track.videoId
      ? `https://music.youtube.com/watch?v=${encodeURIComponent(item.track.videoId)}`
      : null);
    if (!url) continue;
    lines.push(`#EXTINF:-1,${`${item.track.artist ? `${item.track.artist} - ` : ""}${item.track.track}`.replace(/[\\r\\n]/g, " ")}`, url);
  }
  return lines.join("\n");
}

export function playlistCsv(tracks: readonly PlaylistCandidate[]): string {
  const quote = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return [
    ["position", "track", "artist", "recorded_events", "latest_event", "youtube_music_url"].join(","),
    ...tracks.map((item, index) => [
      String(index + 1), quote(item.track.track), quote(item.track.artist ?? ""),
      String(item.count), quote(new Date(item.latestMs).toISOString()),
      quote(item.track.url ?? (item.track.videoId ? `https://music.youtube.com/watch?v=${encodeURIComponent(item.track.videoId)}` : "")),
    ].join(",")),
  ].join("\n");
}
