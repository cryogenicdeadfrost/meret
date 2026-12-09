import { Activity, AudioWaveform, Clock3, Music2, Play, Repeat2, Video } from "lucide-react";
import { useState } from "react";
import { ImportPanel } from "../components/ImportPanel";
import type { ImportSummary, TrackReturn } from "../types/analysis";

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function formatGap(ms: number): string {
  const hours = ms / 3_600_000;
  if (hours < 48) return `${hours.toFixed(1)} hours`;
  const days = hours / 24;
  if (days < 60) return `${days.toFixed(1)} days`;
  return `${(days / 30.4375).toFixed(1)} months`;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function ReturnGraph({ items }: { items: readonly TrackReturn[] }) {
  const max = Math.max(1, ...items.map((item) => item.gapMs));
  if (!items.length) return <p className="empty-state">No repeated track IDs yet. A return interval needs at least two observations of the same track.</p>;
  return <div className="return-graph">
    {items.slice(0, 8).map((item, index) => (
      <div className="return-item" key={`${item.track}-${item.from}-${item.to}`}>
        <div className="return-heading"><span>{item.track}{item.artist ? ` · ${item.artist}` : ""}</span><strong>{formatGap(item.gapMs)}</strong></div>
        <div className="return-track"><span style={{ width: `${Math.max(3, (item.gapMs / max) * 100)}%` }} /></div>
        <div className="return-dates"><span>{formatDate(item.from)}</span><span>return #{item.repeatNumber} · {formatDate(item.to)}</span></div>
      </div>
    ))}
  </div>;
}

function MusicDashboard({ summary }: { summary: ImportSummary }) {
  const music = summary.music;
  const maxDay = Math.max(1, ...music.dailyActivity.map((day) => day.count));
  return <>
    <div className="metrics-grid">
      <Metric label="MUSIC EVENTS" value={music.events.toLocaleString()} detail="YouTube Music history records" />
      <Metric label="UNIQUE TRACKS" value={music.uniqueTracks.toLocaleString()} detail="Distinct track identities" />
      <Metric label="RETURN RATE" value={`${(music.repeatRate * 100).toFixed(1)}%`} detail="Events on tracks heard more than once" />
      <Metric label="MEDIAN RETURN" value={music.medianReturnGapMs === null ? "—" : formatGap(music.medianReturnGapMs)} detail="Between consecutive appearances" />
    </div>
    <div className="analysis-grid">
      <article className="analysis-card">
        <div className="card-kicker">01 / ARTIST SIGNALS</div><h3>Artists, not uploaders</h3>
        {music.topArtists.length ? music.topArtists.slice(0, 8).map((item) => <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count.toLocaleString()}</strong></div>) : <p className="empty-state">No official “Artist - Topic” channel signals found in this selection.</p>}
        <p className="metric-footnote">Artist ranking uses YouTube Music records whose channel is explicitly marked “- Topic”. Other channel names are not silently promoted to artists.</p>
      </article>
      <article className="analysis-card">
        <div className="card-kicker">02 / RETURNING HITS</div><h3>Tracks that came back</h3>
        {music.returningHits.length ? music.returningHits.slice(0, 8).map((item) => <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count}×</strong></div>) : <p className="empty-state">No repeated track IDs found yet.</p>}
        <p className="metric-footnote">Repeated observations are retained. Tracks are matched by YouTube video ID where available.</p>
      </article>
    </div>
    <article className="analysis-card full-card">
      <div className="card-kicker">03 / THE LONG WAY BACK</div><h3>Longest gaps between returns</h3>
      <p className="section-intro">Each bar is the elapsed time between consecutive appearances of the same track. Longer bars mean a longer absence before it returned.</p>
      <ReturnGraph items={music.longestReturns} />
    </article>
    <div className="analysis-grid">
      <article className="analysis-card">
        <div className="card-kicker">04 / MOST RECENT</div><h3>Last heard</h3>
        {music.lastHeard ? <div className="last-heard"><Music2 size={20}/><div><strong>{music.lastHeard.track}</strong><span>{music.lastHeard.artist ?? "Artist metadata unavailable"}</span><small>{formatDate(music.lastHeard.timestamp)}</small></div></div> : <p className="empty-state">No timestamped music events.</p>}
        <div className="card-kicker sequence-kicker">RECENT SEQUENCE</div>
        <ol className="sequence-list">{music.recentSequence.slice(-10).reverse().map((item, index) => <li key={`${item.timestamp}-${index}`}><span>{item.track}</span><small>{item.artist ?? formatDate(item.timestamp)}</small></li>)}</ol>
      </article>
      <article className="analysis-card">
        <div className="card-kicker">05 / MUSIC OVER TIME · UTC</div><h3>Listening activity</h3>
        <div className="activity-chart" role="img" aria-label="Daily YouTube Music event counts">
          {music.dailyActivity.slice(-120).map((day) => <div className="activity-column" key={day.date} title={`${day.date}: ${day.count} events`}><span style={{ height: `${Math.max(3, (day.count / maxDay) * 100)}%` }} /></div>)}
        </div>
        <div className="timeline-labels"><span>{music.dailyActivity[0]?.date ?? "No timestamp"}</span><span>{music.dailyActivity.at(-1)?.date ?? ""}</span></div>
        <p className="metric-footnote">{music.uniqueTopicArtists} Topic-channel artist signals · {music.nonTopicChannelEvents.toLocaleString()} music events came from other channel types.</p>
      </article>
    </div>
    <div className="diagnostics"><span><strong>{summary.diagnostics.missingTimestamp}</strong> missing timestamps</span><span><strong>{summary.diagnostics.missingTitle}</strong> missing titles</span><span><strong>{summary.diagnostics.excludedCommunityPosts}</strong> community posts excluded</span></div>
  </>;
}

function YoutubeDashboard({ summary }: { summary: ImportSummary }) {
  const youtube = summary.youtube;
  const maxDay = Math.max(1, ...youtube.dailyActivity.map((day) => day.count));
  return <>
    <div className="metrics-grid">
      <Metric label="YOUTUBE EVENTS" value={youtube.events.toLocaleString()} detail="Ordinary YouTube watch history" />
      <Metric label="UNIQUE VIDEOS" value={youtube.uniqueVideos.toLocaleString()} detail="Distinct video IDs" />
      <Metric label="CHANNELS" value={youtube.uniqueChannels.toLocaleString()} detail="Video uploader channels" />
      <Metric label="MUSIC EVENTS" value={summary.music.events.toLocaleString()} detail="Kept separate from this view" />
    </div>
    <div className="analysis-grid">
      <article className="analysis-card"><div className="card-kicker">01 / VIDEO CHANNELS</div><h3>Channels you watched</h3>
        {youtube.topChannels.slice(0, 10).map((item) => <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count.toLocaleString()}</strong></div>)}
      </article>
      <article className="analysis-card"><div className="card-kicker">02 / MOST WATCHED TITLES</div><h3>Videos in the history</h3>
        {youtube.topVideos.slice(0, 10).map((item) => <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count.toLocaleString()}</strong></div>)}
      </article>
    </div>
    <article className="analysis-card full-card"><div className="card-kicker">03 / VIDEO ACTIVITY · UTC</div><h3>Viewing timeline</h3>
      <div className="activity-chart" role="img" aria-label="Daily YouTube event counts">{youtube.dailyActivity.slice(-120).map((day) => <div className="activity-column" key={day.date} title={`${day.date}: ${day.count} events`}><span style={{ height: `${Math.max(3, (day.count / maxDay) * 100)}%` }} /></div>)}</div>
      <div className="timeline-labels"><span>{youtube.dailyActivity[0]?.date ?? "No timestamp"}</span><span>{youtube.dailyActivity.at(-1)?.date ?? ""}</span></div>
    </article>
    <p className="metric-footnote">These are video uploader channels, not music artists. Shorts and other video views stay in this section.</p>
  </>;
}

function Dashboard({ summary, fileName }: { summary: ImportSummary; fileName: string }) {
  const [view, setView] = useState<"music" | "youtube">("music");
  return <section className="dashboard" aria-label="Your listening analysis">
    <div className="dashboard-heading">
      <div><div className="eyebrow"><span className="eyebrow-line" /> HISTORY ANALYSED</div><h2>The shape of your<br /><em>{view === "music" ? "listening." : "viewing."}</em></h2></div>
      <p className="file-label">{fileName} · {summary.totalRecords.toLocaleString()} records</p>
    </div>
    <div className="dataset-tabs" role="tablist" aria-label="Choose analysis dataset">
      <button type="button" role="tab" aria-selected={view === "music"} className={view === "music" ? "active" : ""} onClick={() => setView("music")}><Music2 size={15}/> YouTube Music <span>{summary.music.events.toLocaleString()}</span></button>
      <button type="button" role="tab" aria-selected={view === "youtube"} className={view === "youtube" ? "active" : ""} onClick={() => setView("youtube")}><Video size={15}/> YouTube <span>{summary.youtube.events.toLocaleString()}</span></button>
    </div>
    {view === "music" ? <MusicDashboard summary={summary}/> : <YoutubeDashboard summary={summary}/>}
    <p className="caveat"><Activity size={13}/> A history event does not prove a full play or active attention. No listening duration is inferred.</p>
  </section>;
}

export function App() {
  const [analysis, setAnalysis] = useState<{ summary: ImportSummary; name: string } | null>(null);
  return <main className="shell">
    <nav className="topbar"><a className="wordmark" href="/" aria-label="MERET home">MERET<span>✳</span></a><div className="nav-meta"><span className="version-tag">V1.1</span></div></nav>
    <section className="hero">
      <div className="eyebrow"><span className="eyebrow-line" /> A PERSONAL MUSIC INTELLIGENCE STUDIO</div>
      <h1>Your listening.<br /><em>Decoded.</em></h1>
      <p className="hero-copy">A deeper look at the music that found its way into your days. Statistical rigour underneath. A little wonder on the surface.</p>
      <ImportPanel onImported={(summary, name) => setAnalysis({ summary, name })}/>
    </section>
    {analysis && <Dashboard summary={analysis.summary} fileName={analysis.name}/>}
    <footer className="footer"><span>MERET / MUSIC HISTORY, ACTUALLY ANALYSED</span><span><Clock3 size={13}/> BUILT AROUND THE DATA, NOT THE VIBES</span></footer>
  </main>;
}
