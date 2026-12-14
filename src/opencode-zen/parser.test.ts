import assert from "node:assert/strict";
import { test } from "node:test";

import { parseOpenCodeZenPricingHtml } from "./parser.ts";

const when = (gt: number) => ({ context: { gt } });

function parse(input: unknown) {
  return parseOpenCodeZenPricingHtml(
    JSON.stringify({
      object: "list",
      data: [
        {
          name: "GPT-6.3 Astra",
          type: "chat",
          cost: {
            text: {
              input: {
                price: 2,
                cache: { read: 0.2 },
                overrides: [{ when: when(272_000), price: 4, cache: { read: 0.4 } }],
              },
              output: { price: 12, overrides: [{ when: when(272_000), price: 18 }] },
            },
            audio: input === undefined ? undefined : { input },
          },
        },
      ],
    }),
  );
}

test("Zen audio overrides keep their own thresholds and leave text tiers unchanged", () => {
  const rows = parse({
    price: 40,
    cache: { read: 0.4 },
    overrides: [
      { when: when(512_000), price: 80 },
      { when: when(128_000), price: 60, cache: { read: 0.6 } },
    ],
  });
  assert.deepEqual(
    rows.map(({ notes: _notes, ...row }) => row),
    parse(undefined),
  );
  for (const { notes } of rows) {
    assert.equal(
      notes,
      "Audio input $40 per 1M tokens (cached read $0.4); " +
        "Audio input (> 128K context tokens) $60 per 1M tokens (cached read $0.6); " +
        "Audio input (> 512K context tokens) $80 per 1M tokens",
    );
  }
});

test("Zen audio without overrides keeps its existing price note", () => {
  assert.equal(parse({ price: 40 })[0]?.notes, "Audio input $40 per 1M tokens");
});

test("Zen rejects unknown audio override fields and duplicate thresholds", () => {
  const override = { when: when(128_000), price: 60 };
  assert.throws(
    () => parse({ price: 40, overrides: [{ ...override, unknown: true }] }),
    /cost\.audio\.input overrides\[0\] has unexpected fields: unknown/,
  );
  assert.throws(
    () => parse({ price: 40, overrides: [override, override] }),
    /cost\.audio\.input has duplicate context tiers/,
  );
});
