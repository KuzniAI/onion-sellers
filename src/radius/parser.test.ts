import { expect, test } from "vite-plus/test";

import { parseRadiusPricingJson } from "./parser.ts";

function payload(models: unknown[], overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({ ok: true, currency: "USD", models, ...overrides });
}

test("parses chat models, expands context tiers, records discounts, and skips non-chat models", () => {
  const rows = parseRadiusPricingJson(
    payload([
      {
        id: "claude-haiku-5-5",
        name: "Claude Haiku 5.5",
        type: "chat",
        lab: "Anthropic",
        free: false,
        cost: {
          input: 0.1,
          output: 0.5,
          cacheRead: 0.01,
          cacheWrite: 0.125,
          tiers: [
            {
              inputTokensAbove: 100_000,
              input: 0.5,
              output: 2.5,
              cacheRead: 0.05,
              cacheWrite: 0.625,
            },
          ],
        },
        data_policy: { used_for_training: false, max_retention_days: 30 },
      },
      {
        id: "mistral-5-flash",
        name: "Mistral 5 Flash",
        type: "chat",
        lab: "Mistral AI",
        free: false,
        cost: { input: 0.105, output: 0.3, cacheRead: 0.0125, cacheWrite: 0 },
        discount: {
          percent: 50,
          ends_at: "2027-01-01T00:00:00Z",
          list_cost: { input: 0.21, output: 0.6, cacheRead: 0.025, cacheWrite: 0 },
        },
        data_policy: { used_for_training: false, max_retention_days: 0 },
      },
      {
        id: "flux-3-image",
        name: "FLUX 3 Image",
        type: "image",
        lab: "Black Forest Labs",
        free: false,
        cost: { input: 0, output: 0, imageOutput: 9.82 },
      },
      {
        id: "clef",
        name: "Clef",
        type: "classifier",
        lab: "Cloudflare",
        free: false,
        cost: { input: 0.24, output: 0, cacheRead: 0, cacheWrite: 0 },
      },
      {
        id: "recursive/flint",
        name: "(Free) Flint (trains on data)",
        type: "chat",
        lab: "Recursive",
        free: true,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        data_policy: { used_for_training: true, max_retention_days: null },
      },
    ]),
  );

  expect(rows).toEqual([
    {
      modelId: "claude-haiku-5-5",
      model: "Claude Haiku 5.5 (≤ 100K tokens)",
      lab: "Anthropic",
      free: false,
      priceInput: 0.1,
      priceOutput: 0.5,
      priceCachedRead: 0.01,
      priceCachedWrite: 0.125,
      usedForTraining: false,
      maxRetentionDays: 30,
    },
    {
      modelId: "claude-haiku-5-5",
      model: "Claude Haiku 5.5 (> 100K tokens)",
      lab: "Anthropic",
      free: false,
      priceInput: 0.5,
      priceOutput: 2.5,
      priceCachedRead: 0.05,
      priceCachedWrite: 0.625,
      usedForTraining: false,
      maxRetentionDays: 30,
    },
    {
      modelId: "mistral-5-flash",
      model: "Mistral 5 Flash",
      lab: "Mistral AI",
      free: false,
      priceInput: 0.105,
      priceOutput: 0.3,
      priceCachedRead: 0.0125,
      priceCachedWrite: 0,
      usedForTraining: false,
      maxRetentionDays: 0,
      notes: "50% discount until 2027-01-01T00:00:00Z (list $0.21/$0.6 per 1M)",
    },
    {
      modelId: "recursive/flint",
      model: "(Free) Flint (trains on data)",
      lab: "Recursive",
      free: true,
      priceInput: 0,
      priceOutput: 0,
      priceCachedRead: 0,
      priceCachedWrite: 0,
      usedForTraining: true,
      maxRetentionDays: null,
    },
  ]);
});

test("rejects non-USD currency, unknown cost fields, duplicate tiers, and empty chat list", () => {
  expect(() =>
    parseRadiusPricingJson(
      payload(
        [
          {
            id: "a",
            name: "Model A",
            type: "chat",
            lab: "Lab",
            free: false,
            cost: { input: 1, output: 2 },
          },
        ],
        { currency: "EUR" },
      ),
    ),
  ).toThrow(/pricing payload not found/);

  expect(() =>
    parseRadiusPricingJson(
      payload([
        {
          id: "a",
          name: "Model A",
          type: "chat",
          lab: "Lab",
          free: false,
          cost: { input: 1, output: 2, reasoning: 5 },
        },
      ]),
    ),
  ).toThrow(/has unexpected fields: reasoning/);

  expect(() =>
    parseRadiusPricingJson(
      payload([
        {
          id: "a",
          name: "Model A",
          type: "chat",
          lab: "Lab",
          free: false,
          cost: {
            input: 1,
            output: 2,
            tiers: [
              { inputTokensAbove: 200_000, input: 2, output: 4 },
              { inputTokensAbove: 200_000, input: 3, output: 6 },
            ],
          },
        },
      ]),
    ),
  ).toThrow(/duplicate inputTokensAbove thresholds/);

  expect(() =>
    parseRadiusPricingJson(
      payload([
        {
          id: "img",
          name: "Img",
          type: "image",
          lab: "Lab",
          free: false,
          cost: { input: 0, output: 0 },
        },
      ]),
    ),
  ).toThrow(/no chat model rows found/);
});
