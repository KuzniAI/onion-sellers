---
name: verify-onion-sellers
description: Drive onion-sellers the way a user does and capture proof - runs the ranking pipeline and serves the static site from an isolated copy, without spending Artificial Analysis quota. Use when a change to src/, config/ or site/ needs to be proven in the real app, not only by vp test.
---

# Verify onion-sellers

The surfaces are the pipeline CLI (`src/index.ts`, `src/repair.ts`) and two static pages: the public price page (`site/index.html`) and the local-only rankings page (`site/rankings.html`). The feature journeys are in [features/](features/README.md).

**Do not run `npm start` in the checkout to verify.** It spends the shared Artificial Analysis quota (100 requests a day), rewrites `config/model-mapping.json`, and with `PARSER_REPAIR=1` in `.env` can launch an agent that rewrites parsers.

Run every command from the repo root:

```bash
V=.claude/skills/verify-onion-sellers/scripts/verify.ts
```

Needs Node 26, `node_modules/`, Google Chrome (`CHROME_BIN` overrides the macOS path), network access to the pricing sources, and previous data in `data/` or on `origin/data`. Rankings also need `data/artificial-analysis/language-models.json` from an earlier `npm start`; without it the harness runs `--prices-only` and only the price page works.

## Launch

```bash
node $V launch
```

Copies `src/`, `config/`, `site/` and `package.json` to a temporary run directory, seeds its `data/`, runs the pipeline there, and serves the site on a free port. Ready when it prints `RUN=`, `URL=` and `EVIDENCE=` and the line above them says `pipeline exit code 0`. Set `VERIFY_RUN_ROOT` to choose where run directories go. Runs do not share state, so several can run at once.

After editing code, re-run in the same run (the server picks up the new files):

```bash
node $V pipeline "$RUN"
```

## Doctor

```bash
node $V doctor "$RUN"
```

Prints `OK` when the port is served by this run, the copy matches the working tree (spot check of the site, categories and `src/index.ts`) and rankings exist. It does not compare every source file, so run `pipeline` after any edit.

## Drive

```bash
node $V drive "$RUN" <step> [<step>...]            # public price page
node $V drive-rankings "$RUN" <step> [<step>...]   # local rankings page
```

Each call opens a fresh headless Chrome (empty `localStorage`), loads the site at 1280px, waits for the table, and runs the steps in order. State does not carry between calls, so put a whole journey in one call. An uncaught page error fails the call.

| Step                   | Effect                                                          |
| ---------------------- | --------------------------------------------------------------- |
| `click:<css>`          | real mouse click on the first match; fails if hidden or covered |
| `select:<css>=<value>` | set a `<select>` and fire `change`                              |
| `text:<css>`           | print visible text of all matches; fails if none                |
| `shot:<name>`          | full-page `<name>.png` plus page text `<name>.txt` in evidence  |
| `width:<px>`           | resize; under 600 emulates a phone                              |
| `fits`                 | fail if the page scrolls sideways                               |

Quote steps that contain spaces or `>`.

## Evidence

Never publish evidence from a run with rankings: it contains Artificial Analysis data.

Everything lands in `data/verify-evidence/<run>/` (gitignored): `pipeline.log`, `recommendations.json`, `sources.json`, `model-mapping.json`, and your screenshots.

- Drive the user path: real pipeline, real clicks. Do not call internal functions or edit the output JSON to produce the state you want.
- Capture before and after an action, not only the final screen.
- Check side effects: compare on-screen numbers with `recommendations.json`, and diff `model-mapping.json` against `config/model-mapping.json`.
- **What is not real:** Artificial Analysis responses are replayed from the seeded `language-models.json`. Provider downloads are live. A change to `src/artificial-analysis/fetch.ts` (pagination, errors, tier fallback, 429 handling) is **not** verified by this; say so, and ask before spending quota on a live run.
- The pipeline runs with `CI=1`, `PARSER_REPAIR=0` and a fake key, without `.env`.

## Cleanup

```bash
node $V cleanup "$RUN"
```

Stops the server this run started and deletes the run directory. Evidence stays. Run it after failed attempts too.
