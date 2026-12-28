# Refresh and rank

`npm start` downloads provider pricing, gets the latest LiveBench release and writes the rankings.

## Sub-features

- `rank-refresh` writes `data/<provider>/models-pricing.json` for each source.
- `rank-match` matches provider names to LiveBench ids.
- `rank-score` writes `data/recommendations.json` and `data/sources.json`.
- `rank-fail` exits 1 and keeps old data when a source fails.

## How to get to it (user POV)

- Run `npm start` locally.
- The daily GitHub workflow runs the same command.

## Driving it with verify.ts

Preconditions: baseline.

- **Run.** `node $V pipeline "$RUN"` prints `pipeline exit code 0`.
- **Refresh.** `grep "^Wrote" data/verify-evidence/$(basename "$RUN")/pipeline.log` shows one line per source with a non-zero model count.
- **Match.** `pipeline.log` says how many offers matched and lists LiveBench models with no offer. Unexpected names there usually need an alias.
- **Score.** `recommendations.json` has every category in `config/categories.json`; `sources.json` lists each provider with `"status": "refreshed"`.

## Gotchas

- Most offers have no rating: LiveBench tests only some models.
- A provider download can fail on its own. The source is then `cached` and the exit code 1. Re-run before blaming the change.
- `rank-fail` is not driven: there is no user switch that breaks a source. To prove a failure path, break `sourceUrl` in the run copy only, run `node src/index.ts` there, and say it was a fault injection.
