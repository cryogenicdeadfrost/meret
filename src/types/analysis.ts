export interface RankedItem {
  readonly name: string;
  readonly count: number;
}

export interface DailyCount {
  readonly date: string;
  readonly count: number;
}

export interface ImportSummary {
  readonly totalRecords: number;
  readonly musicEvents: number;
  readonly youtubeEvents: number;
  readonly uniqueVideos: number;
  readonly uniqueTracks: number;
  readonly uniqueChannels: number;
  readonly firstEvent: string | null;
  readonly lastEvent: string | null;
  readonly topChannels: readonly RankedItem[];
  readonly topTracks: readonly RankedItem[];
  readonly dailyActivity: readonly DailyCount[];
  readonly shannonEntropy: number;
  readonly simpsonConcentration: number;
  readonly diagnostics: {
    readonly totalRecords: number;
    readonly acceptedRecords: number;
    readonly excludedCommunityPosts: number;
    readonly missingTimestamp: number;
    readonly missingTitle: number;
    readonly unknownSource: number;
  };
}
