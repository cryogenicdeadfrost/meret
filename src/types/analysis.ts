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
  readonly videoId: string | null;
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
  readonly url: string | null;
}

export interface MusicEvent extends RecentTrack {
  readonly timestampMs: number;
  readonly hour: number;
  readonly weekday: number;
  readonly dayKey: string;
}

export interface ArtistTrack {
  readonly key: string;
  readonly title: string;
  readonly videoId: string | null;
  readonly url: string | null;
  readonly count: number;
  readonly firstHeard: string;
  readonly lastHeard: string;
}

export interface ArtistProfile {
  readonly name: string;
  readonly events: number;
  readonly uniqueTracks: number;
  readonly mostPlayed: ArtistTrack | null;
  readonly tracks: readonly ArtistTrack[];
  readonly hourlyActivity: readonly number[];
}

export interface TrackPair {
  readonly first: RecentTrack;
  readonly second: RecentTrack;
  readonly count: number;
  readonly medianGapMs: number;
  readonly sameHourCount: number;
}

export interface PatternCluster {
  readonly id: number;
  readonly label: string;
  readonly days: number;
  readonly events: number;
  readonly peakHour: number;
  readonly hourlyProfile: readonly number[];
}

export interface ListeningSession {
  readonly id: string;
  readonly dayKey: string;
  readonly start: string;
  readonly end: string;
  readonly startMs: number;
  readonly endMs: number;
  readonly observedSpanMs: number;
  readonly eventCount: number;
  readonly uniqueTracks: number;
  readonly tracks: readonly RecentTrack[];
  readonly startHour: number;
  readonly endHour: number;
}

export interface DaypartCount {
  readonly label: string;
  readonly events: number;
  readonly sessions: number;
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
  readonly timeline: readonly MusicEvent[];
  readonly artists: readonly ArtistProfile[];
  readonly hourlyActivity: readonly number[];
  readonly weekdayHourActivity: readonly (readonly number[])[];
  readonly transitions: readonly TrackPair[];
  readonly playlists: readonly TrackPair[];
  readonly patternClusters: readonly PatternCluster[];
  readonly dailyUniqueCorrelation: number | null;
  readonly sessions: readonly ListeningSession[];
  readonly longestSession: ListeningSession | null;
  readonly medianSessionSpanMs: number | null;
  readonly daypartActivity: readonly DaypartCount[];
  readonly repeatIntervalsMs: readonly number[];
  readonly dateRange: { readonly first: string | null; readonly last: string | null };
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
