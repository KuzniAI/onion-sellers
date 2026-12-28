import { expect, test } from "vite-plus/test";

import {
  buildVariant,
  isWithinFrontierCutoff,
  validateConfig,
  type AaModel,
  type Candidate,
  type CategoriesConfig,
} from "./compute-scores.ts";
import { sourceStatus } from "../pricing/manifest.ts";

function makeConfig(overrides: Partial<CategoriesConfig> = {}): CategoriesConfig {
  return {
    expectedIntelligenceIndexVersion: 5.1,
    costFloorPerTask: 0.25,
    responseTimeFloorSeconds: 15,
    frontierPriceCutoffPer1M: 4,
    categories: {
      codingHeavy: {
        quality: { engineeringIndex: 0.6, intelligenceIndex: 0.4 },
        pointsPerCostDoubling: 1.5,
        pointsPerTimeDoubling: 1,
      },
    },
    ...overrides,
  };
}

function makeAaModel(priceInput: number, priceOutput: number): AaModel {
  return {
    id: "model-1",
    name: "Example Model (High)",
    slug: "example-model-high",
    model_creator: { id: "creator-1" },
    evaluations: {
      artificial_analysis_intelligence_index: 45,
      artificial_analysis_engineering_index: 48,
      artificial_analysis_finance_and_accounting_index: 50,
      artificial_analysis_strategy_and_ops_index: 52,
    },
    artificial_analysis_intelligence_index_cost: {
      cost_per_task: { total_cost: 1.2 },
    },
    pricing: {
      price_1m_input_tokens: priceInput,
      price_1m_output_tokens: priceOutput,
    },
    performance_v3: {
      mean_output_tokens_per_second: 100,
      mean_time_to_first_answer_token_seconds: 5,
    },
  };
}

test("validateConfig requires a positive frontierPriceCutoffPer1M", () => {
  expect(() => validateConfig(makeConfig(), 5.1)).not.toThrow();
  expect(() => validateConfig(makeConfig({ frontierPriceCutoffPer1M: 0 }), 5.1)).toThrow(
    /frontierPriceCutoffPer1M must be a positive number/,
  );
  expect(() => validateConfig(makeConfig({ frontierPriceCutoffPer1M: -2 }), 5.1)).toThrow(
    /frontierPriceCutoffPer1M must be a positive number/,
  );
  expect(() =>
    validateConfig(makeConfig({ frontierPriceCutoffPer1M: undefined as unknown as number }), 5.1),
  ).toThrow(/frontierPriceCutoffPer1M must be a positive number/);
});

test("frontier cutoff excludes models at or above $4/1M AA list price", () => {
  expect(isWithinFrontierCutoff({ aaPriceBlendedPer1M: 3.75 }, 4)).toBe(true);
  expect(isWithinFrontierCutoff({ aaPriceBlendedPer1M: 4 }, 4)).toBe(false);
  expect(isWithinFrontierCutoff({ aaPriceBlendedPer1M: 16 }, 4)).toBe(false);
});

test("discounted provider pricing cannot bypass the AA list frontier cutoff", () => {
  // AA list price is (1 + 3*5) / 4 = $4/1M (frontier), even though OpenRouter batch
  // offers it at half price ($2/1M blended).
  const candidate: Candidate = {
    provider: "openrouter",
    model: "OpenAI: GPT-6.1 Terra",
    priceInput: 0.5,
    priceOutput: 2.5,
  };
  const variant = buildVariant(candidate, makeAaModel(1, 5));
  expect(Array.isArray(variant)).toBe(false);
  if (Array.isArray(variant)) return;

  expect(variant.priceBlendedPer1M).toBe(2);
  expect(variant.aaPriceBlendedPer1M).toBe(4);
  expect(isWithinFrontierCutoff(variant, 4)).toBe(false);
});

test("non-frontier model passes cutoff and keeps provider-scaled cost per task", () => {
  // AA list price is (0.3 + 3*1.2) / 4 = $0.975/1M; provider charges half ($0.4875/1M).
  const candidate: Candidate = {
    provider: "opencode-go",
    model: "DeepSeek V4.1 Flash",
    priceInput: 0.15,
    priceOutput: 0.6,
  };
  const variant = buildVariant(candidate, makeAaModel(0.3, 1.2));
  expect(Array.isArray(variant)).toBe(false);
  if (Array.isArray(variant)) return;

  expect(variant.aaPriceBlendedPer1M).toBeCloseTo(0.975);
  expect(isWithinFrontierCutoff(variant, 4)).toBe(true);
  expect(variant.costPerTask).toBeCloseTo(0.6);
});

test("source status distinguishes a cached fetch from this run even on the same day", () => {
  const time = "2026-12-28T12:00:00.000Z";
  const start = Date.parse(time);
  expect(sourceStatus(time, start)).toEqual({ fetchedAt: time, status: "refreshed" });
  expect(sourceStatus(time, start + 1)).toEqual({ fetchedAt: time, status: "cached" });
  for (const missing of [undefined, "invalid"])
    expect(sourceStatus(missing, start)).toEqual({ fetchedAt: null, status: "unavailable" });
});
