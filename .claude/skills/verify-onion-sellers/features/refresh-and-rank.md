# Refresh and rank

`npm start` downloads provider pricing, gets benchmark data, updates the model mapping and writes the rankings.

## Sub-features

- `rank-refresh` writes `data/<provider>/models-pricing.json` for each source.
- `rank-map` adds new provider models to `config/model-mapping.json`.
- `rank-score` writes `data/recommendations.json` and `data/sources.json`.
- `rank-fail` exits 1 and keeps old data when a source fails.

## How to get to it (user POV)

- Run `npm start` locally.
- The daily GitHub workflow runs `npm run prices`, which stops after pricing and writes only `data/sources.json`.

## Driving it with verify.ts

Preconditions: baseline.

- **Run.** `node $V pipeline "$RUN"` prints `pipeline exit code 0`.
- **Refresh.** `grep "^Wrote" data/verify-evidence/$(basename "$RUN")/pipeline.log` shows one line per source with a non-zero model count.
- **Replay.** The log has a `[verify] replaying` line.
- **Map.** `diff config/model-mapping.json data/verify-evidence/$(basename "$RUN")/model-mapping.json` shows only entries the change should add. The checkout file is unchanged.
- **Score.** `recommendations.json` has every category in `config/categories.json`; `sources.json` lists each provider with `"status": "refreshed"`.

## Gotchas

- The committed mapping trails live catalogs, so a large mapping diff is normal. Compare with a run of the unchanged code before blaming your change.
- Many `Skipping ...` lines are normal: the benchmark data covers only some models.
- A provider download can fail on its own. The source is then `cached` and the exit code 1. Re-run before blaming the change.
- `rank-fail` is not driven: there is no user switch that breaks a source. To prove a failure path, break `sourceUrl` in the run copy only, run `node src/index.ts` there with `--import` of `replay-aa.ts`, and say it was a fault injection.
