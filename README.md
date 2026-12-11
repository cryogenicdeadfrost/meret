# MERET

MERET is a local-first analysis tool for YouTube Music and YouTube watch history exported through Google Takeout. It turns the event log into a searchable music catalogue and a set of temporal, artist, track, and sequence analyses.

The name comes from Meret, an Egyptian figure associated with music. The project is built around a fairly simple idea: keep the source data intact, make the transformations inspectable, and be precise about what the resulting numbers mean.

## What it does

- Imports a Google Takeout `watch-history.json` file directly in the browser.
- Streams the top-level JSON array through a Web Worker instead of parsing the entire export on the UI thread.
- Keeps YouTube Music and ordinary YouTube activity in separate views.
- Builds a searchable track catalogue with artist filtering, event counts, latest appearance, and external music-provider search links.
- Offers optional Apple Music catalogue lookup for selected tracks, including matched album artwork, album links, artist links, and track links.
- Builds custom playlists from recent appearances, recorded frequency, lower-frequency discovery with artist variety, or observed track transitions.
- Exports generated playlists as M3U, CSV, or JSON without uploading the imported history.
- Publishes private YouTube playlists through the official YouTube Data API after explicit Google OAuth consent, preserving original video IDs.
- Includes an optional Windows companion agent that watches a local Takeout/Google Drive sync folder, merges snapshots incrementally, and exposes a token-protected loopback import endpoint.
- Shows artist catalogues, track-level frequency, first and last appearances, and hourly activity.
- Measures repeat events and return intervals while preserving repeated records.
- Mines adjacent-track transitions and short-session co-occurrences.
- Displays hourly and weekday activity, including an interactive weekday-by-hour heatmap.
- Clusters daily hourly activity profiles with deterministic K-means.
- Provides a momentum-based track ranking with chronological walk-forward evaluation and popularity baselines.
- Includes a Research Lab for implemented descriptive probes, experimental methods, and approaches that need data the export does not contain.
- Exposes a normalized event ledger and import diagnostics.

## Getting started

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the local Vite URL, export your YouTube history from Google Takeout, and import the `watch-history.json` file. Analysis runs in the browser. MERET does not require an account or a backend service. Optional artwork lookup sends only the selected track title and artist to Apple’s public iTunes Search API. The imported Takeout file is not uploaded.

For a production build and local verification:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run preview
```

## How to read the results

Takeout is an activity log. A record is evidence that an event was recorded by Google, not proof that a track played to completion or received someone's full attention. The export does not provide reliable listening duration, skips, impressions, or audio features. MERET therefore reports recorded events and does not convert them into listening minutes.

Repeated events are retained. The same video ID at different timestamps is not deduplicated. Track catalogue entries are grouped using normalized artist and title information, so separate uploads or versions can sometimes share an identity. That grouping is useful for exploration, but it does not establish that two records refer to the same recording.

Artist attribution is deliberately conservative. A channel explicitly marked `- Topic` is treated as an artist signal. Other channel and uploader names are not automatically promoted to performer credits. Topic metadata is useful evidence, not a complete or authoritative credits database.

Time-of-day analysis uses the browser's local timezone. Relative date ranges are anchored to the newest valid timestamp in the imported dataset, not to the current date. Sequence and session analyses use adjacent timestamped music events and their documented time-gap rules; they describe temporal proximity, not musical similarity or intent.

Forecast scores are relative rankings, not calibrated probabilities. The evaluation uses chronological holdouts to reduce leakage from future events. Correlation and descriptive associations are not causal explanations. Research Lab entries identify whether a method is implemented, a prototype, or blocked by missing data.

## Data handling

The browser import is processed in a local Web Worker. There is no MERET upload endpoint. The optional local Takeout agent stores its SQLite ledger, merged JSON, and bearer token on the user’s computer and binds its API to 127.0.0.1. Google OAuth access tokens for YouTube playlist publishing remain in memory for the current page session and are not written to local storage. The optional Apple catalogue lookup sends only the selected track query to Apple. The project does not need your personal export to build or test.

See [the local Takeout agent guide](docs/TAKEOUT_AGENT.md) for automatic folder ingestion and Windows Task Scheduler setup, and [the YouTube publishing guide](docs/YOUTUBE_PUBLISHING.md) for Google OAuth configuration. Google Takeout currently offers scheduled exports every two months for one year, not daily YouTube watch-history exports. The local agent scans every 60 seconds while running and imports a new snapshot when it appears.

Do not commit Takeout exports, personal event logs, or derived personal datasets. Use synthetic fixtures for tests and bug reports. The repository's ignore rules cover common export and private-data paths, but check staged files before every commit.

## Engineering notes

- Raw Takeout records are kept separate from normalized analysis representations.
- Repeated events and source timestamps are preserved.
- Timestamp parsing and source classification happen during ingestion.
- Expensive import work runs in a Web Worker.
- Core analysis code avoids untyped `any`.
- Graph construction is bounded rather than generating every possible pair.
- Metrics should state their unit, denominator, assumptions, and limitations.
- Predictive evaluation must respect event chronology.
- Tests use synthetic data. Never use a personal Takeout export as a fixture.

## Current limitations

Takeout does not contain enough information to infer completed plays, listening duration, skips, exposure, audio embeddings, or the reason a track was selected. It is also a single-user history, not a population dataset. Methods that need those signals are documented as future work rather than approximated with unrelated fields.

Artist metadata can be incomplete. Title cleanup and artist/title grouping are heuristic. Results should be read as analysis of the exported records, not as a definitive account of a person's musical preferences. External catalogue matches are optional and can be missing or ambiguous. MERET requires an exact title and, when available, artist match before showing Apple catalogue artwork. Provider search links are searches, not confirmed track identities. Playlist exports are files for compatible players. The optional YouTube publisher creates a private YouTube playlist using original video IDs. YouTube Music may surface that playlist under the same Google account, but item availability depends on the underlying YouTube video and is not guaranteed for every track. Spotify and Apple Music publishing are not yet implemented. Missing video IDs are skipped rather than guessed.

## License

MIT. See [LICENSE](LICENSE).
