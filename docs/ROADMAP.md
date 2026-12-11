# Roadmap

## M0 — Foundation
- [x] MERET identity and project structure
- [x] Strict TypeScript baseline
- [x] CI workflow
- [x] Synthetic Takeout fixture
- [x] Initial schema and normalization contracts
- [x] First deterministic diversity metrics

## M1 — Reliable ingestion
- [ ] Streaming JSON array tokenizer in a Web Worker
- [ ] Progress, cancellation, and bounded-memory batches
- [ ] Record-level validation and import diagnostics
- [ ] Source scope: YouTube Music / YouTube / combined
- [ ] Explicit community-post and non-track filtering
- [ ] Large-file benchmark

## M2 — Entity resolution
- [ ] Reversible title cleanup
- [ ] Video ID parsing and URL edge-case tests
- [ ] Channel taxonomy: Topic / VEVO / label / uploader / unknown
- [ ] Artist and track resolution with confidence/evidence
- [ ] Manual corrections and aliases

## M3 — Statistical foundation
- [ ] Frequency distributions and rank stability
- [ ] Shannon entropy, Simpson diversity, HHI
- [ ] Bayesian artist affinity with prior sensitivity
- [ ] Robust summaries and uncertainty intervals
- [ ] Metric definitions surfaced in UI

## M4 — Temporal and behavioural mining
- [ ] Circadian and weekly patterns using circular statistics
- [ ] Change-point detection (CUSUM, then Bayesian online methods)
- [ ] Sequential patterns and transition matrices
- [ ] Return-time analysis with right-censoring
- [ ] Preference drift and counterfactual summaries

## M5 — Network science and exploratory ML
- [ ] Sparse artist co-occurrence graph
- [ ] Community detection and centrality
- [ ] Clustering and dimensionality reduction as optional exploratory views
- [ ] Time-aware evaluation and stability diagnostics

## M6 — Wrapped and Card Studio
- [ ] Editorial story templates
- [ ] Custom themes and aspect ratios
- [ ] Evidence-backed narrative copy
- [ ] PNG / SVG / PDF export
- [ ] Privacy review before sharing

## M8 — External integrations\n- [x] Official YouTube playlist publishing with user-authorized OAuth\n- [x] Local Takeout watcher and multiplicity-aware snapshot merge\n- [ ] Track resolver with candidate review for records missing original video IDs\n- [ ] Spotify playlist publishing adapter\n- [ ] Optional backend OAuth authorization-code flow for refreshable credentials\n\n## M7 — Polish
- [ ] Accessibility and keyboard navigation
- [ ] Mobile layouts
- [ ] Performance budgets and regression benchmarks
- [ ] Documentation and release automation
