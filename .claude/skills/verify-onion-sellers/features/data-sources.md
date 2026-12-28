# Data sources

The footer says how fresh the data is and links each pricing source.

## Sub-features

- `sources-status` shows up to date, cached or overdue.
- `sources-list` links every provider.
- `sources-mobile` fits a phone screen.

## How to get to it (user POV)

- Scroll to `Data sources`; open `Browse all pricing sources`.
- A warning link under the date appears when something is stale.

## Driving it with verify.ts

Preconditions: baseline with benchmark data. Use `drive-rankings`.

- **Status.** `text:#status text:#pricing text:#benchmark`. A clean run says `All sources up to date`; the provider count matches `sources.json`.
- **List.** `'click:#sources summary' text:#directory shot:sources`.
- **Mobile.** `width:390 fits shot:mobile`, then repeat after switching to each tab.

## Gotchas

- `#benchmark` shows the replay time, not the date of the benchmark data: the pipeline rewrites `fetchedAt`. Do not treat it as proof of fresh benchmarks.
- The cached and 36 hour overdue states need stale data and are not driven by a normal run.
