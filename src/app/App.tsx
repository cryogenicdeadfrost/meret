import { Activity, AudioWaveform, Database, LockKeyhole, Sparkles } from "lucide-react";
import { useState } from "react";
import { ImportPanel } from "../components/ImportPanel";

const pillars = [
  { icon: Activity, title: "Temporal intelligence", copy: "Find the rhythms, returns, and turning points in your listening." },
  { icon: AudioWaveform, title: "Taste, quantified", copy: "Measure diversity, affinity, concentration, and change over time." },
  { icon: Sparkles, title: "Stories worth keeping", copy: "Turn defensible discoveries into expressive, shareable cards." },
];

export function App() {
  const [importedName, setImportedName] = useState<string | null>(null);

  return (
    <main className="shell">
      <nav className="topbar">
        <a className="wordmark" href="/" aria-label="MERET home">MERET<span>✳</span></a>
        <div className="nav-meta"><span className="status-dot" /> LOCAL-FIRST ANALYTICS</div>
      </nav>

      <section className="hero">
        <div className="eyebrow"><span className="eyebrow-line" /> A PERSONAL MUSIC INTELLIGENCE STUDIO</div>
        <h1>Your listening.<br /><em>Decoded.</em></h1>
        <p className="hero-copy">
          A deeper look at the music that found its way into your days.
          Statistical rigour underneath. A little wonder on the surface.
        </p>
        <ImportPanel onImported={setImportedName} />
        {importedName && <p className="import-note">Selected: {importedName}. File selection works; analysis is the next milestone.</p>}
        <div className="privacy-note"><LockKeyhole size={14} /> Your export is processed locally. Nothing is uploaded.</div>
      </section>

      <section className="pillars" aria-label="MERET capabilities">
        {pillars.map(({ icon: Icon, title, copy }, index) => (
          <article className="pillar" key={title}>
            <div className="pillar-index">0{index + 1}</div>
            <Icon size={20} strokeWidth={1.5} />
            <h2>{title}</h2>
            <p>{copy}</p>
          </article>
        ))}
      </section>

      <footer className="footer">
        <span>MERET / RESEARCH-GRADE PERSONAL ANALYTICS</span>
        <span><Database size={13} /> BUILT TO KEEP YOUR DATA YOURS</span>
      </footer>
    </main>
  );
}
