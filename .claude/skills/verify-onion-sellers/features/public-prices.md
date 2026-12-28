# Public prices

A visitor looks up what each provider charges for a model.

## Driving it with verify.ts

Preconditions: baseline.

- **Open.** `node $V drive-prices "$RUN" text:#date text:#count shot:prices`. The offer count equals the sum of `models` across `data/*/models-pricing.json`.
- **Sort.** `select:#sort=output text:'tbody tr:first-child'`.
- **Filter.** `select:#provider=copilot text:#count`.
- **Mobile.** `width:390 fits shot:mobile`.

## Gotchas

- There is no typing step, so search is not covered. Report it as unverified.
