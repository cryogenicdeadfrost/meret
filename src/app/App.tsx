import { Activity, AudioWaveform, Database, LockKeyhole, Music2, Sparkles } from "lucide-react";
import { useState } from "react";
import { ImportPanel } from "../components/ImportPanel";
import type { ImportSummary } from "../types/analysis";

const pillars = [
  { icon: Activity, title: "Temporal intelligence", copy: "Find the rhythms, returns, and turning points in your listening." },
  { icon: AudioWaveform, title: "Taste, quantified", copy: "Measure diversity, affinity, concentration, and change over time." },
  { icon: Sparkles, title: "Stories worth keeping", copy: "Turn defensible discoveries into expressive, shareable cards." },
];

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <article className="metric"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function Dashboard({ summary, fileName }: { summary: ImportSummary; fileName: string }) {
  const maxDay = Math.max(1, ...summary.dailyActivity.map((day) => day.count));
  return (
    <section className="dashboard" aria-label="Your listening analysis">
      <div className="dashboard-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> FIRST PASS / IMPORT COMPLETE</div><h2>The shape of your<br /><em>listening.</em></h2></div>
        <p className="file-label">{fileName}</p>
      </div>
      <div className="metrics-grid">
        <Metric label="EVENTS IN EXPORT" value={summary.totalRecords.toLocaleString()} detail="Raw records scanned" />
        <Metric label="MUSIC EVENTS" value={summary.musicEvents.toLocaleString()} detail="YouTube Music records" />
        <Metric label="UNIQUE TRACKS" value={summary.uniqueTracks.toLocaleString()} detail="Title + channel identity" />
        <Metric label="UNIQUE VIDEOS" value={summary.uniqueVideos.toLocaleString()} detail="Video IDs, repeated plays retained" />
      </div>
      <div className="analysis-grid">
        <article className="analysis-card">
          <div className="card-kicker">01 / CHANNEL DISTRIBUTION</div><h3>Where it came from</h3>
          {summary.topChannels.length ? summary.topChannels.slice(0, 6).map((item) => (
            <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count.toLocaleString()}</strong></div>
          )) : <p className="empty-state">No channel metadata found in this export.</p>}
          <p className="metric-footnote">Shannon entropy: {summary.shannonEntropy.toFixed(3)} nats · Simpson concentration: {summary.simpsonConcentration.toFixed(3)}</p>
        </article>
        <article className="analysis-card">
          <div className="card-kicker">02 / MOST FREQUENT TITLES</div><h3>On repeat</h3>
          {summary.topTracks.length ? summary.topTracks.slice(0, 6).map((item) => (
            <div className="rank-row" key={item.name}><span>{item.name}</span><strong>{item.count.toLocaleString()}</strong></div>
          )) : <p className="empty-state">No titled events were available.</p>}
          <p className="metric-footnote">Counts are events, not verified full plays.</p>
        </article>
      </div>
      <article className="analysis-card activity-card">
        <div className="card-kicker">03 / ACTIVITY OVER TIME · UTC</div><h3>Your timeline</h3>
        <div className="activity-chart" role="img" aria-label="Daily event counts">
          {summary.dailyActivity.slice(-120).map((day) => (
            <div className="activity-column" key={day.date} title={day.date + ": " + day.count + " events"}>
              <span style={{ height: Math.max(3, (day.count / maxDay) * 100) + "%" }} />
            </div>
          ))}
        </div>
        <div className="timeline-labels"><span>{summary.firstEvent ? new Date(summary.firstEvent).toLocaleDateString() : "No timestamp"}</span><span>{summary.lastEvent ? new Date(summary.lastEvent).toLocaleDateString() : ""}</span></div>
      </article>
      <div className="diagnostics">
        <span><strong>{summary.diagnostics.excludedCommunityPosts}</strong> community posts excluded</span>
        <span><strong>{summary.diagnostics.missingTimestamp}</strong> missing timestamps</span>
        <span><strong>{summary.diagnostics.missingTitle}</strong> missing titles</span>
        <span><strong>{summary.diagnostics.unknownSource}</strong> unknown-source records</span>
      </div>
      <p className="caveat"><LockKeyhole size={13} /> Analysis ran in your browser. MERET does not infer listening duration or assume every watch event was completed.</p>
    </section>
  );
}

export function App() {
  const [analysis, setAnalysis] = useState<{ summary: ImportSummary; name: string } | null>(null);

  return (
    <main className="shell">
      <nav className="topbar">
        <a className="wordmark" href="/" aria-label="MERET home">MERET<span>✳</span></a>
        <div className="nav-meta"><span className="status-dot" /> LOCAL-FIRST ANALYTICS <span className="version-tag">V1.0</span></div>
      </nav>
      <section className="hero">
        <div className="eyebrow"><span className="eyebrow-line" /> A PERSONAL MUSIC INTELLIGENCE STUDIO</div>
        <h1>Your listening.<br /><em>Decoded.</em></h1>
        <p className="hero-copy">A deeper look at the music that found its way into your days. Statistical rigour underneath. A little wonder on the surface.</p>
        <ImportPanel onImported={(summary, name) => setAnalysis({ summary, name })} />
        <div className="privacy-note"><LockKeyhole size={14} /> Your export is processed locally. Nothing is uploaded.</div>
      </section>
      {analysis && <Dashboard summary={analysis.summary} fileName={analysis.name} />}
      <section className="pillars" aria-label="MERET capabilities">
        {pillars.map(({ icon: Icon, title, copy }, index) => (
          <article className="pillar" key={title}>
            <div className="pillar-index">0{index + 1}</div><Icon size={20} strokeWidth={1.5} /><h2>{title}</h2><p>{copy}</p>
          </article>
        ))}
      </section>
      <footer className="footer">
        <span>MERET / VERSION 1.0.0 / RESEARCH-GRADE PERSONAL ANALYTICS</span>
        <span><Database size={13} /> <Music2 size={13} /> BUILT TO KEEP YOUR DATA YOURS</span>
      </footer>
    </main>
  );
}
