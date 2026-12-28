# onion-sellers verification map

User-facing behavior to verify. Read this, then the matching feature file.

## Baseline preconditions

- `V=.claude/skills/verify-onion-sellers/scripts/verify.ts`
- A run from `node $V launch`, with `RUN` set to the printed path and `doctor` reporting `OK`.
- Model names, scores and counts change daily. Assert them against this run's `recommendations.json`, never against numbers written here.

## Features

- [Public prices](./public-prices.md): the page published to GitHub Pages.
- [Refresh and rank](./refresh-and-rank.md): the pipeline, model mapping and its failure exit.
- [Browse rankings](./browse-rankings.md) (local only): task, chef's pick, row detail, efforts and dominated models.
- [Filter and compare](./filter-and-compare.md): provider filter, By provider and Compare views.
- [Data sources](./data-sources.md): freshness status, source list and narrow screens.
- [Repair a parser](./repair-parser.md): the `npm run repair` command.
