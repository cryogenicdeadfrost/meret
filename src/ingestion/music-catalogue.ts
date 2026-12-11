export interface StoreMetadata {
  readonly trackName: string;
  readonly artistName: string;
  readonly collectionName: string | null;
  readonly artworkUrl: string | null;
  readonly trackUrl: string | null;
  readonly artistUrl: string | null;
  readonly collectionUrl: string | null;
  readonly genre: string | null;
  readonly releaseDate: string | null;
  readonly match: "artist-and-title" | "title-only";
}

interface ITunesResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
  artistViewUrl?: string;
  collectionViewUrl?: string;
  primaryGenreName?: string;
  releaseDate?: string;
}

interface ITunesResponse {
  resultCount?: number;
  results?: ITunesResult[];
}

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function secureHttps(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function storeSearchLinks(track: string, artist: string | null) {
  const query = [track, artist].filter(Boolean).join(" ");
  const encoded = encodeURIComponent(query);
  return {
    youtubeMusic: `https://music.youtube.com/search?q=${encoded}`,
    appleMusic: `https://music.apple.com/search?term=${encoded}`,
    spotify: `https://open.spotify.com/search/${encoded}`,
    deezer: `https://www.deezer.com/search/${encoded}`,
  };
}

export async function findStoreMetadata(
  track: string,
  artist: string | null,
  signal?: AbortSignal,
): Promise<StoreMetadata | null> {
  const term = [track, artist].filter(Boolean).join(" ");
  const endpoint = new URL("https://itunes.apple.com/search");
  endpoint.searchParams.set("term", term);
  endpoint.searchParams.set("entity", "song");
  endpoint.searchParams.set("limit", "10");
  endpoint.searchParams.set("country", "FR");

  const response = await fetch(endpoint, { ...(signal ? { signal } : {}), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Catalogue lookup failed (${response.status}).`);
  const payload = await response.json() as ITunesResponse;
  const targetTrack = normalize(track);
  const targetArtist = artist ? normalize(artist) : null;
  const candidates = (payload.results ?? []).filter((item) => item.trackName && item.artistName);
  const exact = candidates.find((item) =>
    normalize(item.trackName ?? "") === targetTrack &&
    targetArtist !== null &&
    normalize(item.artistName ?? "") === targetArtist
  );
  const titleOnly = exact ?? (!targetArtist
    ? candidates.find((item) => normalize(item.trackName ?? "") === targetTrack)
    : undefined);
  const match = exact ?? titleOnly;
  if (!match?.trackName || !match.artistName) return null;

  const artwork = secureHttps(match.artworkUrl100)?.replace(/100x100bb\./, "600x600bb.") ?? null;
  return {
    trackName: match.trackName,
    artistName: match.artistName,
    collectionName: match.collectionName ?? null,
    artworkUrl: artwork,
    trackUrl: secureHttps(match.trackViewUrl),
    artistUrl: secureHttps(match.artistViewUrl),
    collectionUrl: secureHttps(match.collectionViewUrl),
    genre: match.primaryGenreName ?? null,
    releaseDate: match.releaseDate ?? null,
    match: exact ? "artist-and-title" : "title-only",
  };
}
