# Filter and compare

A visitor limits rankings to their providers and compares prices side by side.

## Sub-features

- `filter-providers` limits offers to checked providers.
- `filter-persist` keeps the choice across reloads.
- `view-provider` shows one top model per provider.
- `view-compare` shows a $/task matrix for 2 to 4 providers.

## How to get to it (user POV)

- `Providers` menu at the top right.
- `By provider` and `Compare` buttons.

## Driving it with verify.ts

Preconditions: baseline with benchmark data. Use `drive-rankings`.

- **Filter.** `text:#count 'click:#filterLabel' 'click:#choices input' text:#filterLabel text:#count`. The first provider is unchecked and the offer count changes.
- **By provider.** `'click:.tabs button:nth-child(2)' text:thead text:#count shot:by-provider`. The first column is `Provider · top model`.
- **Compare.** `'click:.tabs button:nth-child(3)' text:thead shot:compare`. Columns are provider names; the lowest price in a row is highlighted.

## Gotchas

- Each `drive` call starts with empty `localStorage`, and there is no reload step, so `filter-persist` is not covered. Report it as unverified.
- Compare allows 2 to 4 providers; extra checkboxes are disabled and clicking them changes nothing.
