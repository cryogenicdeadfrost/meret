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
