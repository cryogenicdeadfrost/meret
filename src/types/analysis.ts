export interface RankedItem {
  readonly name: string;
  readonly count: number;
}

export interface DailyCount {
  readonly date: string;
  readonly count: number;
}

export interface TrackReturn {
  readonly track: string;
  readonly artist: string | null;
  readonly gapMs: number;
  readonly from: string;
  readonly to: string;
  readonly repeatNumber: number;
}

export interface RecentTrack {
  readonly track: string;
  readonly artist: string | null;
  readonly timestamp: string;
  readonly videoId: string | null;
}

export interface MusicAnalysis {
  readonly events: number;
  readonly uniqueTracks: number;
  readonly uniqueTopicArtists: number;
  readonly repeatRate: number;
  readonly medianReturnGapMs: number | null;
  readonly lastHeard: RecentTrack | null;
  readonly longestReturn: TrackReturn | null;
  readonly longestReturns: readonly TrackReturn[];
  readonly recentSequence: readonly RecentTrack[];
  readonly topArtists: readonly RankedItem[];
  readonly topTracks: readonly RankedItem[];
  readonly returningHits: readonly RankedItem[];
  readonly dailyActivity: readonly DailyCount[];
  readonly nonTopicChannelEvents: number;
}

export interface YoutubeAnalysis {
  readonly events: number;
  readonly uniqueVideos: number;
  readonly uniqueChannels: number;
  readonly topChannels: readonly RankedItem[];
  readonly topVideos: readonly RankedItem[];
  readonly dailyActivity: readonly DailyCount[];
}

export interface ImportSummary {
  readonly totalRecords: number;
  readonly music: MusicAnalysis;
  readonly youtube: YoutubeAnalysis;
  readonly diagnostics: {
    readonly totalRecords: number;
    readonly acceptedRecords: number;
    readonly excludedCommunityPosts: number;
    readonly missingTimestamp: number;
    readonly missingTitle: number;
    readonly unknownSource: number;
  };
}
