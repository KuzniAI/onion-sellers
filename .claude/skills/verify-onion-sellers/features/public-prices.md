# Public prices

A visitor looks up what each provider charges for a model. This is the only published page.

## Driving it with verify.ts

Preconditions: baseline, with or without benchmark data.

- **Open.** `node $V drive "$RUN" text:#date text:#count shot:prices`. The offer count equals the sum of `models` across `data/*/models-pricing.json`.
- **Sort.** `select:#sort=output text:'tbody tr:first-child'`.
- **Filter.** `select:#provider=copilot text:#count`.
- **Mobile.** `width:390 fits shot:mobile`.
- **No benchmark data.** The page requests only `data/sources.json` and `data/<provider>/models-pricing.json`.

## Gotchas

- There is no typing step, so search is not covered. Report it as unverified.
