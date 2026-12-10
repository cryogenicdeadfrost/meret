# MERET

> Your listening history, but make it statistically defensible.

A YouTube Music / YouTube Takeout analysis studio. Temporal mining, artist graphs, Bayesian affinity, questionable attachment to repeat listens, and Wrapped cards that actually cite their own math.

MERET is named after the Egyptian figure associated with music, singing, dancing, and rejoicing. Ambitious brief for a pile of JSON exported by Google. The current release adds a paper-focused Research Lab to the analysis studio. It separates live descriptive probes, experimental prototypes, and methods blocked on missing data.

## Version 3.0.0

The importer is the boring part. The interesting part is what happens after the JSON is parsed.

- Import Google Takeout's \`watch-history.json\` in the browser.
- Parse the top-level JSON array incrementally in a Web Worker. The full export is never read into one giant UI-thread string.
- Choose YouTube Music, YouTube, or both.
- Analyse YouTube Music and ordinary YouTube watch history in separate views. Shorts channels never enter the music artist ranking.
- Rank artist signals only when the Takeout channel is explicitly marked `- Topic`; other uploader/channel names are not silently treated as performers.
- Find returning hits, repeat-event rate, median return interval, the most recently heard track, and a chronological recent-track sequence.
- Visualise the longest gaps between consecutive appearances of the same track ID, including the two timestamps that define each return.
- Inspect separate daily activity timelines and ordinary YouTube uploader/video rankings.
- Rank artists by distinct songs heard, then by the most-replayed single track in each artist's catalogue.
- Open artist profiles to inspect track-level frequencies, first/last recorded appearance, and hourly activity.
- Switch between all history, the last 90 days, and the last 7 days.
- Explore ordered A → B transitions as a directed track network. Edge thickness shows repeated adjacent-event transitions, and edge inspection exposes count and median gap.
- Inspect the weekday × hour heatmap with keyboard, pointer, and touch interaction, including exact counts and relative intensity.
- Use the Next Up forecast: a relative momentum score blending 7-, 30-, and 90-day event counts with a lifetime prior. The latest 24 hours are held out of the forecast score to reduce current-session bias.
- Inspect comeback candidates when a track returns after a 14-day gap, and compare them with lifetime GOAT rankings.
- Generate session-pair playlist seeds with direct YouTube Music links.
- Inspect a weekday-by-hour heatmap, hourly distribution, and raw normalized event ledger.
- Cluster daily hourly distributions with deterministic K-means (K=3) to identify recurring time-of-day shapes.
- Inspect import diagnostics for community posts, missing timestamps, missing titles, and unknown sources.\n- Open the Research Lab for ten selectable experimental directions, plain-language model explanations, equations, data requirements, evaluation protocols, failure modes, and a curated ten-paper reading list ordered by publication date.\n- Inspect the ten newest recorded events separately from the ten highest-activation tracks.\n- Probe ACT-R-inspired recency/frequency activation, event-gap burstiness, hourly entropy, directed transitions, and adjacent-window artist-distribution drift.\n- Distinguish live descriptive probes from incomplete prototypes and experiments requiring audio, exposure, or multi-user data.
- Keep repeated watch events. No deduplication by video ID.

The dashboard is descriptive and event-based. It does not claim that a watch event means a complete play, active attention, or a known duration. No imaginary listening minutes. We have standards.

Sequence transitions use adjacent timestamped music events on the same local date with a maximum 90-minute gap. Session playlist pairs are temporal co-occurrences, not proof of an album or shared theme. K-means uses only 24 hourly event proportions per day. It does not infer genre, mood, or audio similarity. SVM is intentionally absent because this export contains no labelled prediction target. Correlation is descriptive and is never presented as causation. The scatter plot compares daily event volume with distinct identified artist count, avoiding the mechanically coupled event-count versus distinct-track-count comparison.

## Development

Requires Node.js 20+.

\`\`\`bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
\`\`\`

## Takeout format and modelling rules

Google Takeout's \`watch-history.json\` is a top-level JSON array. Records can contain \`header\`, \`title\`, \`titleUrl\`, \`subtitles\`, \`time\`, \`products\`, and \`activityControls\`.

- YouTube Music and regular YouTube records can coexist.
- Missing \`subtitles\` is normal. Missing channel metadata is not fatal.
- Community posts are excluded from track counts.
- URL-only titles are not treated as track names.
- The same video ID at different timestamps is a repeated event, not a duplicate.
- A channel name is not automatically an artist. \`- Topic\` is evidence, not proof.
- Temporal charts use the browser/device local timezone. The source timestamp is preserved as an ISO timestamp.
- Shannon entropy is measured in nats. Simpson concentration is \`sum(p_i^2)\`, not its complementary diversity index.

## Engineering rules

1. Raw records stay immutable. Normalization gets its own representation.
2. Keep performer, uploader, label, and channel identities separate.
3. Preserve repeated events.
4. Parse timestamps once and keep invalid timestamps visible in diagnostics.
5. Analytics run off the UI thread. Dashboard aggregations are computed in linear passes over the selected event set; chart components reuse precomputed aggregates instead of rescanning the event log for every cell.
6. No \`any\` in the core engine.
7. No unbounded all-pairs graph construction.
8. Every metric documents its unit, denominator, assumptions, and edge cases.
9. Predictive evaluation uses chronological splits.
10. Personal Takeout exports and derived personal datasets do not belong in Git. Synthetic fixtures only.

## Privacy

The import and first-pass analysis run in your browser. The file is passed to a local Web Worker and is not sent to a MERET server. Do not commit personal Takeout exports or attach them to issues.

## Roadmap

The current release covers ingestion, source separation, artist-level catalogues, repeat-return analysis, session transitions, directed track networks, interactive hourly heatmaps, K-means temporal clustering, a momentum-based next-week ranking, comeback detection, raw event inspection, and a selectable research workbench. Censor-aware survival estimation, fitted point processes, statistically tested periodicity, motif null models, Bayesian affinity, audio metadata enrichment, and multi-user causal evaluation remain research milestones. Advanced ML is welcome. Cargo-cult ML is not.

## License

MIT. See [LICENSE](LICENSE).
