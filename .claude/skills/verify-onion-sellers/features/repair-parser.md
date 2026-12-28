# Repair a parser

`npm run repair -- <source-id>` refreshes one source and has a coding agent rewrite its parser if it throws.

## Sub-features

- `repair-usage` rejects a bad source id with usage text.
- `repair-rewrite` rewrites a broken parser.

## How to get to it (user POV)

- `npm run repair -- --help`, or `npm run repair -- <source-id> [--attempts N] [--force]`.
- `repair.yml` runs it when the daily workflow fails.

## Driving it with verify.ts

Preconditions: baseline.

- **Usage.** `(cd "$RUN" && node src/repair.ts --help)` lists the source ids; `node src/repair.ts nope` exits 2.

## Gotchas

- `repair-rewrite` calls a paid model. Do not run it without the user's permission; report it as unverified.
- Without `--env-file`, a run cannot read `.env`. Keep it that way.
