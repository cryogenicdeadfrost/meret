# Architecture

## Data flow

`Takeout file → streaming parser → structural validation → source classification → normalization → worker analytics → insight model → presentation/export`

Each boundary has an explicit contract. Raw records are immutable and never overwritten by normalization.

## Domain separation

- **Source event:** what the Takeout export actually contains.
- **Normalized event:** parsed source, title candidate, video ID, timestamp, and channel metadata.
- **Entity:** resolved artist/track identity with evidence and confidence.
- **Metric:** a calculation with a documented definition and denominator.
- **Insight:** a human-readable claim linked to the metrics and events that support it.

Do not collapse uploader, label, channel, performer, and artist into one field.

## Ingestion

The export is a top-level JSON array. The production importer should use a streaming tokenizer over `File.stream()` in a Web Worker rather than reading the whole file into a string and calling `JSON.parse` on it. It must support cancellation, progress reporting, malformed-record diagnostics, and bounded memory.

## Repeated events

Repeated video IDs at different timestamps represent repeated events. Do not deduplicate by video ID. Exact duplicate suppression, if offered, must be opt-in and conservative.

## Artist resolution

A channel ending in `- Topic` is stronger performer evidence than a generic uploader or label channel. It is still evidence, not truth. Keep the original channel and record the resolution method and confidence.

## Time

Parse timestamps once, preserve their original text for diagnostics, and validate monotonicity before relying on export order.

## Analytics

The first statistical layer should be deterministic and testable. Advanced models arrive after baseline metrics, synthetic ground-truth fixtures, and performance tests exist.

Watch history does not reliably reveal track duration, complete playback, attention, or intent. We are not making up listening minutes for the sake of a prettier number.

## External catalogue enrichment

Track artwork and release metadata are fetched only after a user requests a lookup for a selected track. The client queries Apple's public iTunes Search API and accepts an exact normalized title plus artist match when an artist signal is available. If no exact match is found, the UI offers provider search links instead of guessing. External metadata is kept in component memory; the Takeout export is not uploaded and no API key is required.

Provider search URLs are discovery links, not identity assertions. Store links are used when the catalogue returns them. Album artwork is presented alongside links to the corresponding store item.

## Playlist construction and export

Custom playlists are deterministic projections of the selected event range. Strategies include latest appearance, recorded event frequency, lower-frequency tracks with artist variety, and a greedy path through observed directed transitions. The sequence strategy uses existing transition counts and does not infer musical similarity. M3U, CSV, and JSON exports are generated in the browser. No external service playlist is created and no playlist data is uploaded.

## YouTube playlist publishing

Playlist generation is provider-independent. The current YouTube adapter uses Google Identity Services in the browser and the official YouTube Data API v3. A user supplies their own Google OAuth web client ID, grants the YouTube management scope, and explicitly publishes a selected mix. Access tokens remain in component memory. MERET creates a private YouTube playlist and inserts distinct original video IDs sequentially. Missing IDs and duplicate IDs are reported rather than silently resolved. Per-item failures are returned as partial results so the created playlist is not lost. The resulting playlist URL uses the YouTube Music web origin; actual music availability depends on each underlying YouTube video.

The static GitHub Pages deployment has no backend for exchanging authorization codes or storing refresh tokens. This implementation therefore uses the browser token flow and short-lived in-memory access tokens. It does not request offline access or persist credentials. A production multi-user OAuth release may require Google's app verification and a backend authorization-code flow.

## Local Takeout agent

The optional Python companion watches a local folder (including a Google Drive for desktop sync folder) for Takeout ZIP files or direct watch-history JSON. It uses only the Python standard library, a SQLite event ledger, and a loopback HTTP API. The browser requests the merged history with a random bearer token. The API binds to 127.0.0.1 and applies an origin allowlist.

Takeout archives are snapshots. For each exact raw-record fingerprint, the agent stores the maximum multiplicity observed across snapshots. This preserves identical repeated records within a snapshot while avoiding repeated imports of the same full history. The merge is monotonic: omissions in later snapshots do not delete older events. There is no globally unique Takeout event identifier, so byte-for-byte identical records from separate partial exports cannot be distinguished with certainty.

Google Takeout's official scheduled export cadence is every two months for one year. The local agent polls its folder every 60 seconds while running and can be registered as a per-user Windows logon task. This automates archive ingestion, not Google's export generation.
