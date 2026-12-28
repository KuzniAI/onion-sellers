// Combines provider pricing with LiveBench results into per-category rankings. The formula
// is documented in config/categories.json.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { RELEASE_FILE, type Release } from "../livebench/fetch.ts";
import { SUITES, type BenchmarkModel, type Suite } from "../livebench/parse.ts";
import { providerStatuses, sourceStatus } from "../pricing/manifest.ts";
import { pricingSources } from "../pricing/sources.ts";

// A PricingSource id, e.g. "copilot".
export type Provider = string;

export interface Candidate {
  provider: Provider;
  model: string;
  priceInput: number;
  priceOutput: number;
}

export interface CategoryConfig {
  description?: string;
  // Mix of suite scores; weights sum to 1.
  quality: Partial<Record<Suite, number>>;
  // The suite whose tasks cost and time are measured on.
  taskSuite: Suite;
  // Quality points a model may give up to be half the price / twice as fast.
  pointsPerCostDoubling: number;
  pointsPerTimeDoubling: number;
  maxListPricePer1M?: number;
  maxCostPerTask?: number;
}

export interface CategoriesConfig {
  // "Cheap enough" and "fast enough": below these, no further credit is earned.
  costFloorPerTask: number;
  timeFloorSeconds: number;
  categories: Record<string, CategoryConfig>;
}

export interface ScoredCandidate {
  provider: Provider;
  model: string;
  benchmarkModel: string;
  score: number;
  breakdown: {
    quality: number;
    costAdjustment: number;
    timeAdjustment: number;
    costPerTask: number;
    timePerTaskSeconds: number;
    suites: Partial<Record<Suite, number>>;
  };
  priceInput: number;
  priceOutput: number;
}

const OUTPUT_TO_INPUT_RATIO = 3;
const REFERENCE_COST = 1;
const REFERENCE_SECONDS = 600;

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

function blendedPrice(priceInput: number, priceOutput: number): number {
  return (priceInput + priceOutput * OUTPUT_TO_INPUT_RATIO) / (1 + OUTPUT_TO_INPUT_RATIO);
}

// Strips variant qualifiers like " (<= 256K tokens)", " (Off-Peak)", " (Peak)" so
// tiered/peak pricing rows collapse to one representative candidate per base model.
export function baseModelName(model: string): string {
  return model.replace(/(\s*\([^)]*\))+\s*$/, "").trim();
}

export function cheapestPerModel(rows: Omit<Candidate, "provider">[]) {
  const byBase = new Map<string, Omit<Candidate, "provider">>();
  for (const row of rows) {
    // Batch prices are for delayed jobs, so they can't serve an interactive agent.
    if (/\(batch\)/i.test(row.model)) continue;
    const base = baseModelName(row.model);
    const existing = byBase.get(base);
    if (
      !existing ||
      blendedPrice(row.priceInput, row.priceOutput) <
        blendedPrice(existing.priceInput, existing.priceOutput)
    ) {
      byBase.set(base, { ...row, model: base });
    }
  }
  return [...byBase.values()];
}

async function loadCandidates() {
  const timestamps = new Map<string, string>();
  const candidates: Candidate[] = [];
  for (const source of pricingSources) {
    let raw: { fetchedAt: string; models: Record<string, unknown>[] };
    try {
      raw = JSON.parse(await readFile(source.outFile, "utf8"));
    } catch (err) {
      // A provider whose parser has never succeeded has no data yet; score the others.
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      console.warn(`No ${source.displayName} pricing data at ${source.outFile}; skipping.`);
      continue;
    }
    timestamps.set(source.id, raw.fetchedAt);
    const { input, output } = source.priceFields;
    const rows = cheapestPerModel(
      raw.models.map((m) => ({
        model: m.model as string,
        priceInput: m[input] as number,
        priceOutput: m[output] as number,
      })),
    );
    candidates.push(...rows.map((row) => ({ provider: source.id, ...row })));
  }
  return { candidates, timestamps };
}

// Order-insensitive, so "Nemotron 3.5 Super VL" matches "nemotron-super-vl-3.5". OpenRouter's
// vendor prefix ("Google: ...") is dropped.
function nameKey(name: string): string {
  return baseModelName(name.replace(/^[^:]+:\s+/, ""))
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export function modelMatcher(models: BenchmarkModel[], aliases: Record<string, string>) {
  const byId = new Map(models.map((model) => [model.id, model]));
  const byKey = new Map(models.map((model) => [nameKey(model.id), model]));
  const aliasByKey = new Map(Object.entries(aliases).map(([name, id]) => [nameKey(name), id]));
  return (name: string): BenchmarkModel | undefined => {
    const key = nameKey(name);
    return byKey.get(key) ?? byId.get(aliasByKey.get(key) ?? "");
  };
}

export function validateConfig(config: CategoriesConfig): void {
  const positive = (value: unknown) => typeof value === "number" && value > 0;
  if (!positive(config.costFloorPerTask) || !positive(config.timeFloorSeconds)) {
    throw new Error("config/categories.json: floors must be positive numbers.");
  }
  for (const [name, category] of Object.entries(config.categories)) {
    const suites = [...Object.keys(category.quality), category.taskSuite];
    const unknown = suites.filter((suite) => !SUITES.includes(suite as Suite));
    if (unknown.length > 0) {
      throw new Error(`Category "${name}" uses unknown suites: ${unknown.join(", ")}.`);
    }
    const total = Object.values(category.quality).reduce((sum, weight) => sum + weight, 0);
    if (Math.abs(total - 1) > 1e-6) {
      throw new Error(`Category "${name}" quality weights must sum to 1 (got ${total}).`);
    }
    for (const key of ["pointsPerCostDoubling", "pointsPerTimeDoubling"] as const) {
      if (!(category[key] >= 0)) throw new Error(`Category "${name}": ${key} must be >= 0.`);
    }
    for (const key of ["maxListPricePer1M", "maxCostPerTask"] as const) {
      if (category[key] !== undefined && !positive(category[key])) {
        throw new Error(`Category "${name}": ${key} must be a positive number.`);
      }
    }
  }
}

// Returns null when the category's limits exclude the offer or LiveBench lacks a result it needs.
export function scoreCandidate(
  candidate: Candidate,
  model: BenchmarkModel,
  category: CategoryConfig,
  config: CategoriesConfig,
): ScoredCandidate | null {
  const listPrice = blendedPrice(model.listPriceInput, model.listPriceOutput);
  if (category.maxListPricePer1M !== undefined && listPrice >= category.maxListPricePer1M) {
    return null;
  }
  const task = model.suites[category.taskSuite];
  if (!task?.seconds) return null;

  const suites: Partial<Record<Suite, number>> = {};
  let quality = 0;
  for (const [suite, weight] of Object.entries(category.quality) as [Suite, number][]) {
    const result = model.suites[suite];
    if (!result) return null;
    suites[suite] = result.score;
    quality += weight * result.score;
  }

  const costPerTask =
    (task.inputCost * candidate.priceInput) / model.listPriceInput +
    (task.outputCost * candidate.priceOutput) / model.listPriceOutput;
  if (category.maxCostPerTask !== undefined && costPerTask > category.maxCostPerTask) return null;

  const costAdjustment =
    -category.pointsPerCostDoubling *
    Math.log2(Math.max(costPerTask, config.costFloorPerTask) / REFERENCE_COST);
  const timeAdjustment =
    -category.pointsPerTimeDoubling *
    Math.log2(Math.max(task.seconds, config.timeFloorSeconds) / REFERENCE_SECONDS);

  return {
    provider: candidate.provider,
    model: candidate.model,
    benchmarkModel: model.id,
    score: round(quality + costAdjustment + timeAdjustment, 1),
    breakdown: {
      quality: round(quality, 1),
      costAdjustment: round(costAdjustment, 2),
      timeAdjustment: round(timeAdjustment, 2),
      costPerTask: round(costPerTask, 4),
      timePerTaskSeconds: Math.round(task.seconds),
      suites,
    },
    priceInput: candidate.priceInput,
    priceOutput: candidate.priceOutput,
  };
}

const readConfig = async (name: string) =>
  JSON.parse(await readFile(path.join("config", name), "utf8"));

export async function computeScores(startedAt: number): Promise<void> {
  const config: CategoriesConfig = await readConfig("categories.json");
  validateConfig(config);
  const blacklist: { match: string; reason: string }[] = await readConfig("blacklist.json");
  const release: Release = JSON.parse(await readFile(RELEASE_FILE, "utf8"));
  const match = modelMatcher(release.models, await readConfig("model-aliases.json"));
  const { candidates, timestamps } = await loadCandidates();

  const rated: { candidate: Candidate; model: BenchmarkModel }[] = [];
  for (const candidate of candidates) {
    const label = `${candidate.provider}/${candidate.model}`;
    const hit = blacklist.find((b) =>
      candidate.model.toLowerCase().includes(b.match.toLowerCase()),
    );
    if (hit) {
      console.warn(`Blacklisted ${label}: ${hit.reason}`);
      continue;
    }
    const model = match(candidate.model);
    // A free offer has no cost to trade off against quality.
    if (model && candidate.priceInput > 0 && candidate.priceOutput > 0) {
      rated.push({ candidate, model });
    }
  }
  const matched = new Set(rated.map(({ model }) => model.id));
  const unsold = release.models.filter((model) => !matched.has(model.id)).map((model) => model.id);
  console.log(`Matched ${rated.length} of ${candidates.length} offers to ${matched.size} models.`);
  if (unsold.length > 0) console.log(`LiveBench models with no offer: ${unsold.join(", ")}`);

  const categories: Record<string, Record<Provider, ScoredCandidate[]>> = {};
  for (const [name, category] of Object.entries(config.categories)) {
    // Ties on the published (rounded) score go to the cheaper offer.
    const scored = rated
      .flatMap(({ candidate, model }) => scoreCandidate(candidate, model, category, config) ?? [])
      .sort((a, b) => b.score - a.score || a.breakdown.costPerTask - b.breakdown.costPerTask);
    if (scored.length === 0) throw new Error(`Category "${name}" has no ratings to publish.`);
    categories[name] = Object.fromEntries(
      pricingSources.map((source) => [
        source.id,
        scored.filter((row) => row.provider === source.id),
      ]),
    );
  }

  const generatedAt = new Date().toISOString();
  await mkdir("data", { recursive: true });
  await writeFile(
    path.join("data", "sources.json"),
    JSON.stringify(
      {
        generatedAt,
        benchmark: { release: release.release, ...sourceStatus(release.fetchedAt, startedAt) },
        providers: providerStatuses(timestamps, startedAt),
      },
      null,
      2,
    ),
  );
  await writeFile(
    path.join("data", "recommendations.json"),
    JSON.stringify({ generatedAt, modelsRated: matched.size, categories }, null, 2),
  );
  console.log(`Wrote ${Object.keys(categories).length} categories to data/recommendations.json`);
}
