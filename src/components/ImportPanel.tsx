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
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  );
}
