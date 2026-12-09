# MERET

> Your listening history, but make it statistically defensible.

A local-first YouTube Music / YouTube Takeout analysis studio. Temporal mining, artist graphs, Bayesian affinity, questionable attachment to repeat listens, and Wrapped cards that actually cite their own math.

MERET is named after the Egyptian figure associated with music, singing, dancing, and rejoicing. Ambitious brief for a pile of JSON exported by Google. We have shipped the first working slice.

## Version 1.0.0

Version 1 is an actual importer, not a decorative file picker.

- Import Google Takeout's \`watch-history.json\` in the browser.
- Parse the top-level JSON array incrementally in a Web Worker. The full export is never read into one giant UI-thread string.
- Choose YouTube Music, YouTube, or both.
- See event counts, unique video IDs, title/channel track identities, top titles and channels, daily activity, Shannon entropy, and Simpson concentration.
- Inspect import diagnostics for community posts, missing timestamps, missing titles, and unknown sources.
- Keep repeated watch events. No deduplication by video ID.

The first-pass dashboard is intentionally descriptive. It does not claim that a watch event means a complete play, active attention, or a known duration. No imaginary listening minutes. We have standards.

## Run locally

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
- Dates in the activity chart are grouped in UTC.
- Shannon entropy is measured in nats. Simpson concentration is \`sum(p_i^2)\`, not its complementary diversity index.

## Engineering rules

1. Raw records stay immutable. Normalization gets its own representation.
2. Keep performer, uploader, label, and channel identities separate.
3. Preserve repeated events.
4. Parse timestamps once and keep invalid timestamps visible in diagnostics.
5. Analytics run off the UI thread.
6. No \`any\` in the core engine.
7. No unbounded all-pairs graph construction.
8. Every metric documents its unit, denominator, assumptions, and edge cases.
9. Predictive evaluation uses chronological splits.
10. Personal Takeout exports and derived personal datasets do not belong in Git. Synthetic fixtures only.

## Privacy

The import and first-pass analysis run in your browser. The file is passed to a local Web Worker and is not sent to a MERET server. Do not commit personal Takeout exports or attach them to issues.

## Roadmap

The first release covers ingestion and descriptive analysis. Entity resolution, temporal inference, sequence mining, sparse artist graphs, survival analysis, Bayesian affinity, and the Wrapped card studio remain subsequent milestones. Advanced ML is welcome. Cargo-cult ML is not.

## License

MIT. See [LICENSE](LICENSE).
