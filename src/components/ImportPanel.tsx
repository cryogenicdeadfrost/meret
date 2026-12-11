import { Activity, FileJson, LoaderCircle, UploadCloud } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ImportScope } from "../types/takeout";
import type { ImportSummary } from "../types/analysis";

type ImportPanelProps = { onImported: (summary: ImportSummary, name: string) => void };
type WorkerMessage =
  | { readonly type: "progress"; readonly bytesRead: number; readonly totalBytes: number; readonly records: number }
  | { readonly type: "complete"; readonly summary: ImportSummary }
  | { readonly type: "error"; readonly message: string };

export function ImportPanel({ onImported }: ImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const workerRef = useRef<Worker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [records, setRecords] = useState(0);
  const [scope, setScope] = useState<ImportScope>("all");
  const [agentUrl, setAgentUrl] = useState("http://127.0.0.1:8765");
  const [agentToken, setAgentToken] = useState("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentStatus, setAgentStatus] = useState<string | null>(null);

  useEffect(() => () => workerRef.current?.terminate(), []);

  function handleFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".json")) {
      setError("Choose the watch-history.json file from Google Takeout.");
      return;
    }
    if (file.size === 0) {
      setError("That file is empty. Pick a valid Takeout export.");
      return;
    }
    workerRef.current?.terminate();
    const worker = new Worker(new URL("../ingestion/import.worker.ts", import.meta.url), { type: "module" });
    workerRef.current = worker;
    setBusy(true);
    setProgress(0);
    setRecords(0);
    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.type === "progress") {
        setProgress(message.totalBytes > 0 ? Math.min(100, (message.bytesRead / message.totalBytes) * 100) : 0);
        setRecords(message.records);
      } else if (message.type === "complete") {
        setProgress(100);
        setBusy(false);
        worker.terminate();
        workerRef.current = null;
        onImported(message.summary, file.name);
      } else {
        setBusy(false);
        setError(message.message);
        worker.terminate();
        workerRef.current = null;
      }
    };
    worker.onerror = () => {
      setBusy(false);
      setError("The analysis worker stopped unexpectedly. Try the export again.");
      worker.terminate();
      workerRef.current = null;
    };
    worker.postMessage({ file, scope });
  }

  async function importFromAgent() {
    setError(null);
    setAgentStatus(null);
    if (!agentToken.trim()) {
      setError("Paste the local agent token from agent-token.txt.");
      return;
    }
    const base = agentUrl.trim().replace(/\/$/, "");
    setAgentBusy(true);
    try {
      const headers = { Authorization: `Bearer ${agentToken.trim()}` };
      const statusResponse = await fetch(`${base}/api/status`, { headers });
      if (!statusResponse.ok) throw new Error(statusResponse.status === 401 ? "The local agent token was rejected." : `Local agent returned ${statusResponse.status}.`);
      const status = await statusResponse.json() as { records: number; snapshots: number; lastImport: string | null };
      if (!status.records) throw new Error("The local agent has no imported history yet. Add a Takeout ZIP or watch-history.json to its watched folder.");
      const historyResponse = await fetch(`${base}/api/history`, { headers });
      if (!historyResponse.ok) throw new Error(`Could not read the merged history (${historyResponse.status}).`);
      const blob = await historyResponse.blob();
      if (!blob.size) throw new Error("The local agent returned an empty history file.");
      setAgentStatus(`${status.records.toLocaleString()} events · ${status.snapshots} snapshots · imported locally`);
      handleFile(new File([blob], "watch-history.json", { type: "application/json" }));
    } catch (agentError) {
      setError(agentError instanceof Error ? agentError.message : "Could not connect to the local Takeout agent.");
    } finally {
      setAgentBusy(false);
    }
  }

  return (
    <div className="import-wrap">
      <input ref={inputRef} className="visually-hidden" type="file" accept=".json,application/json" disabled={busy}
        onChange={(event) => {
          handleFile(event.currentTarget.files?.[0]);
          event.currentTarget.value = "";
        }}
        aria-label="Choose YouTube Takeout watch history JSON"
      />
      <button className="import-button" onClick={() => inputRef.current?.click()} type="button" disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={18} /> : <UploadCloud size={18} />}
        <span>{busy ? "Analysing your export" : "Bring your listening history"}</span>
        <span className="button-arrow">↗</span>
      </button>
      <label className="scope-control">
        Include
        <select value={scope} onChange={(event) => setScope(event.target.value as ImportScope)} disabled={busy}>
          <option value="all">YouTube + YouTube Music</option>
          <option value="youtube-music">YouTube Music only</option>
          <option value="youtube">YouTube only</option>
        </select>
      </label>
      {busy && (
        <div className="progress-wrap" aria-live="polite">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${progress}%` }} /></div>
          <div className="progress-meta"><span>{progress.toFixed(0)}% · records processed</span><span>{records.toLocaleString()} records</span></div>
        </div>
      )}
      <div className="import-caption"><FileJson size={14} /> Google Takeout · watch-history.json</div>
      <details className="local-agent-connect">
        <summary>Connect automatic Takeout folder</summary>
        <p>Run the MERET local agent on this computer, then connect to its loopback address. Your archive stays on this device.</p>
        <label>LOCAL AGENT ADDRESS<input value={agentUrl} onChange={event => setAgentUrl(event.target.value)} spellCheck={false}/></label>
        <label>LOCAL AGENT TOKEN<input type="password" value={agentToken} onChange={event => setAgentToken(event.target.value)} autoComplete="off" placeholder="Paste from agent-token.txt"/></label>
        <button type="button" className="agent-import-button" onClick={importFromAgent} disabled={busy || agentBusy}>
          {agentBusy ? <LoaderCircle className="spin" size={15}/> : <Activity size={15}/>}
          {agentBusy ? "Connecting to local agent…" : "Import latest merged history"}
        </button>
        {agentStatus && <p className="agent-status">{agentStatus}</p>}
      </details>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  );
}
