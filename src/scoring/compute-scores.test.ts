import { expect, test } from "vite-plus/test";
import type { BenchmarkModel } from "../livebench/parse.ts";
import { sourceStatus } from "../pricing/manifest.ts";
import {
  cheapestPerModel,
  modelMatcher,
  scoreCandidate,
  validateConfig,
  type CategoriesConfig,
  type CategoryConfig,
} from "./compute-scores.ts";

const worker: CategoryConfig = {
  quality: { coding: 1 },
  taskSuite: "coding",
  pointsPerCostDoubling: 5,
  pointsPerTimeDoubling: 3,
};
const config: CategoriesConfig = {
  costFloorPerTask: 0.25,
  timeFloorSeconds: 300,
  categories: { codingLight: worker },
};
const model: BenchmarkModel = {
  id: "example-1.0",
  listPriceInput: 1,
  listPriceOutput: 5,
  suites: { coding: { score: 70, inputCost: 3, outputCost: 1, seconds: 600 } },
};
const offer = { provider: "shop", model: "Example 1.0", priceInput: 1, priceOutput: 5 };

test("a costlier task lowers the score by the configured points per doubling", () => {
  // $4 is two doublings above $1; 10 minutes is the reference time.
  expect(scoreCandidate(offer, model, worker, config)?.score).toBe(60);
});

test("input and output cost follow the provider's own prices", () => {
  const discounted = { ...offer, priceInput: 0.5, priceOutput: 10 };
  expect(scoreCandidate(discounted, model, worker, config)?.breakdown.costPerTask).toBe(3.5);
});

test("offers below the cost floor earn no further credit", () => {
  const at = (scale: number) =>
    scoreCandidate({ ...offer, priceInput: scale, priceOutput: 5 * scale }, model, worker, config)
      ?.score;
  expect(at(0.01)).toBe(at(0.0625));
});

test("a provider discount does not bypass the list price limit", () => {
  const limited = { ...worker, maxListPricePer1M: 4 };
  const cheap = { ...offer, priceInput: 0.1, priceOutput: 0.5 };
  expect(scoreCandidate(cheap, model, limited, config)).toBeNull();
});

test("offers above the cost per task limit are not rated", () => {
  expect(scoreCandidate(offer, model, { ...worker, maxCostPerTask: 3.9 }, config)).toBeNull();
  expect(scoreCandidate(offer, model, { ...worker, maxCostPerTask: 4 }, config)).not.toBeNull();
});

test("a model missing a needed suite is not rated", () => {
  const needsAgentic: CategoryConfig = { ...worker, quality: { coding: 0.5, long_agentic: 0.5 } };
  expect(scoreCandidate(offer, model, needsAgentic, config)).toBeNull();
});

test("provider names match LiveBench ids across vendor prefixes, word order and qualifiers", () => {
  const ids = ["nemotron-super-vl-3.5", "gpt-6-luna", "ergo-1.0"];
  const match = modelMatcher(
    ids.map((id) => ({ ...model, id })),
    { "Amazon Ergo": "ergo-1.0" },
  );
  expect(match("Nemotron 3.5 Super VL")?.id).toBe("nemotron-super-vl-3.5");
  expect(match("OpenAI: GPT-6 Luna (≤ 272K tokens)")?.id).toBe("gpt-6-luna");
  expect(match("Amazon Ergo")?.id).toBe("ergo-1.0");
  expect(match("GPT-6 Luna Pro")).toBeUndefined();
  expect(match("GPT-5.6 Luna")).toBeUndefined();
});

test("batch prices never stand in for the interactive price", () => {
  const rows = cheapestPerModel([
    { model: "Example (batch)", priceInput: 1, priceOutput: 2 },
    { model: "Example (Peak)", priceInput: 4, priceOutput: 8 },
    { model: "Example (Off-peak)", priceInput: 2, priceOutput: 4 },
  ]);
  expect(rows).toEqual([{ model: "Example", priceInput: 2, priceOutput: 4 }]);
});

test("validateConfig rejects unknown suites and weights that do not sum to 1", () => {
  const withCategory = (change: object) =>
    ({ ...config, categories: { x: { ...worker, ...change } } }) as CategoriesConfig;
  expect(() => validateConfig(config)).not.toThrow();
  expect(() => validateConfig(withCategory({ quality: { charm: 1 } }))).toThrow(/unknown suites/);
  expect(() => validateConfig(withCategory({ quality: { coding: 0.9 } }))).toThrow(/sum to 1/);
  expect(() => validateConfig(withCategory({ maxCostPerTask: 0 }))).toThrow(/maxCostPerTask/);
});

test("source status distinguishes a cached fetch from this run even on the same day", () => {
  const time = "2026-12-28T12:00:00.000Z";
  const start = Date.parse(time);
  expect(sourceStatus(time, start)).toEqual({ fetchedAt: time, status: "refreshed" });
  expect(sourceStatus(time, start + 1)).toEqual({ fetchedAt: time, status: "cached" });
  for (const missing of [undefined, "invalid"])
    expect(sourceStatus(missing, start)).toEqual({ fetchedAt: null, status: "unavailable" });
});
