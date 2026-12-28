# Agent notes

This project runs directly from Node with native TypeScript support —
there is no build step. `npm start` executes `src/index.ts` as-is via
`node --env-file-if-exists=.env src/index.ts`. Do not add a compile
step or transpile to `.js` before running.

## Edit / check / test loop

After changing any `.ts` file, run:

```bash
vp check --fix
vp test
```

- `vp check` runs formatting (Oxfmt), type-aware linting (Oxlint), and
  type checking (`tsrs`) in one pass using `vite.config.ts`; `--fix`
  applies formatting and safe lint fixes.
- `vp lint` and `vp fmt` run linting and formatting individually.
- `vp test` runs unit tests with Vitest.
- Re-run `npm start` to confirm the code still runs correctly under
  Node's TS support after checks pass.

Repeat edit → check → test until `vp check` and `vp test` report no
issues and formatting makes no further changes.

<!-- entire-agent:begin -->

Read .entire/agent-guide.md for this repository's workflow, source inspection, and verification guidance.
@.entire/agent-guide.md
<!-- entire-agent:end -->
<!-- entire-brain-remember:begin -->

When you verify a new decision, failure cause, or constraint, check the earlier Brain results.
Save each new lesson and its reason after the final commit and before you push.
If you do not commit, save new lessons before your final answer.
Skip known facts, routine checks, temporary failures, and inconclusive measurements.
Use entire brain remember "<lesson and reason>" --path project.development.lesson --json
Choose a specific three-part path when possible, for example constraints.testing.fixtures.
<!-- entire-brain-remember:end -->
