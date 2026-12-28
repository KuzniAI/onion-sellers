# Browse rankings

A visitor picks a task, reads the orchestrator and worker pair (coding tasks) or the chef's pick and its alternative (other tasks), and inspects the ranking table.

## Sub-features

- `browse-task` switches category.
- `browse-detail` expands a row into per-provider offers.
- `browse-dominated` includes dominated models.

## How to get to it (user POV)

- Open the site; `By model` is the default view.
- Task menu at the top left; row names and the checkbox above the table.

## Driving it with verify.ts

Preconditions: baseline.

- **Open.** `node $V drive "$RUN" text:#pick text:#count shot:before`. The orchestrator matches the top `codingHeavy` row and the worker the top `codingLight` row in `recommendations.json`.
- **Task.** `select:#task=codeReview text:#pick`. The pick follows that category.
- **Detail.** `click:.row text:.detail`. Offers show suite scores, points, $/task, minutes and the cost and time adjustments.
- **Dominated.** `click:#dom text:#count`. The variant count rises.

## Gotchas

- `.row` is the first row only. Use `'click:#results tbody tr:nth-child(3) .row'` for the second model (each model has a hidden detail row).
- The table shows 8 rows. `.more` exists only with more than 8 groups; turn on dominated models first if there is none.
