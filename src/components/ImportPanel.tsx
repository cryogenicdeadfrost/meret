import { FileJson, UploadCloud } from "lucide-react";
import { useRef, useState } from "react";

type ImportPanelProps = {
  onImported: (name: string) => void;
};

export function ImportPanel({ onImported }: ImportPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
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

    // Selection only for now. Parsing a 40 MB export on the UI thread is how tabs die.
    onImported(file.name);
  }

  return (
    <div className="import-wrap">
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        accept=".json,application/json"
        onChange={(event) => void handleFile(event.target.files?.[0])}
        aria-label="Choose YouTube Takeout watch history JSON"
      />
      <button className="import-button" onClick={() => inputRef.current?.click()} type="button">
        <UploadCloud size={18} />
        <span>Bring your listening history</span>
        <span className="button-arrow">↗</span>
      </button>
      <div className="import-caption"><FileJson size={14} /> Google Takeout · watch-history.json</div>
      {error && <p className="error-message" role="alert">{error}</p>}
    </div>
  );
}
