export type TakeoutSource = "youtube-music" | "youtube" | "unknown";

export interface TakeoutSubtitle {
  readonly name?: string;
  readonly url?: string;
}

export interface TakeoutRecord {
  readonly header?: string;
  readonly title?: string;
  readonly titleUrl?: string;
  readonly subtitles?: readonly TakeoutSubtitle[];
  readonly time?: string;
  readonly products?: readonly string[];
  readonly activityControls?: readonly string[];
}

export interface NormalizedEvent {
  readonly eventIndex: number;
  readonly source: TakeoutSource;
  readonly rawTitle: string;
  readonly title: string | null;
  readonly videoId: string | null;
  readonly rawChannel: string | null;
  readonly channelUrl: string | null;
  readonly timestampMs: number | null;
  readonly isCommunityPost: boolean;
  readonly isWatchedEvent: boolean;
}

export type ImportScope = "youtube-music" | "youtube" | "all";

export interface ImportDiagnostics {
  readonly totalRecords: number;
  readonly acceptedRecords: number;
  readonly excludedCommunityPosts: number;
  readonly missingTimestamp: number;
  readonly missingTitle: number;
  readonly unknownSource: number;
}
