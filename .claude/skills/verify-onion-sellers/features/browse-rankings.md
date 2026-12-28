# Browse rankings

A visitor picks a task, reads the chef's pick and its alternative, and inspects the ranking table.

## Sub-features

- `browse-task` switches category.
- `browse-detail` expands a row into per-provider offers.
- `browse-efforts` shows all reasoning efforts.
- `browse-dominated` includes dominated models.

## How to get to it (user POV)

- Open `/rankings.html` of a local run (it is never published); `By model` is the default view.
- Task menu at the top left; row names and the two checkboxes above the table.

## Driving it with verify.ts

Preconditions: baseline with benchmark data. Use `drive-rankings`.

- **Open.** `node $V drive-rankings "$RUN" text:#pick text:#count shot:before`. The pick's score and model match the top row of the first category in `recommendations.json`.
- **Task.** `select:#task=codeReview text:#pick`. The pick follows that category.
- **Detail.** `click:.row text:.detail`. Offers show points, $/task, seconds and the cost and time adjustments.
- **Efforts.** `click:#efforts text:#count`. The offer count rises.
- **Dominated.** `click:#dom text:#count`. The variant count rises.

## Gotchas

- `.row` is the first row only. Use `'click:#results tbody tr:nth-child(3) .row'` for the second model (each model has a hidden detail row).
- The table shows 8 rows. `.more` exists only with more than 8 groups; turn on efforts or dominated models first if there is none.
