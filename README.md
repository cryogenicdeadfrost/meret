# MERET

> Your listening history, but make it statistically defensible.
>
> A local-first YouTube Music / YouTube Takeout analysis studio. Temporal mining, artist graphs, Bayesian affinity, questionable attachment to repeat listens, and Wrapped cards that actually cite their own math.

MERET is named after the Egyptian figure associated with music, singing, dancing, and rejoicing. Which is a fairly ambitious brief for a pile of JSON exported by Google. Let's see how far we get.

---

## The pitch

Spotify Wrapped gives you a colourful slideshow and a handful of numbers. MERET is for the person who looks at that slideshow and immediately asks: *what's the denominator, where's the confidence interval, and why is this graph lying to me?*

The goal is to turn a Takeout export into an inspectable personal music dataset, then do something useful with it:

- **Descriptive stats:** frequency, diversity, concentration, rank stability.
- **Temporal analysis:** circadian patterns, weekly rhythms, preference drift, change points.
- **Artist affinity:** Bayesian estimates that don't crown an artist king after two plays and a lucky Tuesday.
- **Sequences:** transitions, recurring patterns, and the occasional extremely predictable loop.
- **Network science:** sparse co-occurrence graphs, communities, centrality. No quadratic memory bonfire.
- **Survival analysis:** time until an artist or track returns, with censoring handled instead of swept under the rug.
- **Wrapped / Card Studio:** editorial cards backed by actual metrics, not horoscope copy in a gradient.

Advanced ML is welcome. Cargo-cult ML is not. Baselines first, benchmarks second, UMAP when there's a reason.

## Current state

This repository is the foundation, not a finished product pretending to be one. The first implementation milestone is reliable ingestion and a defensible domain model. The fancy charts can wait their turn.

| Area | Status |
|---|---|
| Application shell | In progress |
| Takeout ingestion | Schema and classifier foundation |
| Streaming parser / Web Worker | Planned |
| Entity resolution | Planned |
| Statistical engine | Initial metrics |
| Temporal / graph / sequence analysis | Planned |
| Wrapped cards and exports | Planned |

## The export is a crime scene (a manageable one)

Google Takeout's `watch-history.json` is a top-level JSON array. Records can contain `header`, `title`, `titleUrl`, `subtitles`, `time`, `products`, and `activityControls`.

A few things the importer has to respect:

- YouTube Music and regular YouTube records can coexist in the same file.
- Some records have no `subtitles`. Missing artist/channel metadata is not a fatal exception.
- A YouTube community post is not a song. Shocking, I know.
- A title that is just a URL is not a usable track title.
- The same video ID at different timestamps is a repeated event, not a duplicate to delete.
- A channel name is not automatically an artist. `- Topic` is useful evidence; an uploader or label is not a performer just because the string parser got excited.

Also: a watch event is not proof of a complete play, active attention, or track duration. MERET will not invent listening minutes because a dashboard wanted a bigger number.

## Engineering rules (yes, actual rules)

1. Raw records stay immutable. Normalization gets its own representation.
2. Keep performer, uploader, label, and channel identities separate.
3. Preserve repeated events. Never dedupe by video ID alone.
4. Parse timestamps once. Validate ordering before relying on file order.
5. Analytics run off the UI thread.
6. No `any` in the core engine. If a type is painful, fix the model.
7. No unbounded all-pairs graph construction. Sparse means sparse.
8. Every metric documents its unit, denominator, assumptions, and edge cases.
9. Predictive evaluation uses chronological splits. Randomly shuffling time-series data is how you get a very confident lie.
10. Personal Takeout exports and derived personal datasets do not belong in Git. Seriously.

## Stack

- React + TypeScript + Vite
- Web Workers for ingestion and analysis
- Vitest for tests, Biome for formatting/linting
- ECharts / graph tooling only when their value is clear; no dependency collection hobby

Strict TypeScript is enabled, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.

## Get moving

Requirements: Node.js 20+.

```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run test
npm run build
```

## Project layout

```text
src/
  app/                 Application shell
  components/          Reusable UI
  ingestion/           Takeout validation and classification
  normalization/       Titles, channels, artists, entity resolution
  engine/
    worker/            Worker protocol and entry point
    statistics/        Descriptive and Bayesian statistics
    temporal/          Time series and change-point analysis
    graph/             Artist and co-occurrence networks
    sequence/          Sequential pattern mining
    survival/          Return-time analysis
  wrapped/             Story cards and export pipeline
  types/               Domain contracts
tests/                 Synthetic fixtures and regression tests
benchmarks/            Performance checks
docs/                  Architecture and research notes
```

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/ANALYTICS_PRINCIPLES.md](docs/ANALYTICS_PRINCIPLES.md).

## Privacy, because apparently we have to say this

Imports are intended to remain in the browser. No personal listening-history export should be uploaded to a server, committed to this repository, or included in an issue attachment. Synthetic fixtures only.

## Contributing

Open an issue with the problem, expected behaviour, and a way to reproduce it. For math changes, include the definition and at least one test case with a known result. "It looks right on my laptop" is not a proof, chief.

## License

MIT. See [LICENSE](LICENSE).
